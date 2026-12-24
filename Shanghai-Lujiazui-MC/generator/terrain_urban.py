"""
Terrain, Huangpu River, Bund Heritage Waterfront, Binjiang Promenade,
Lujiazui Arterial Roads, Mingzhu Ring Overpass + Elevated Skybridges,
Lujiazui Central Green, Huangpu Cruise Ships, Street Life & Metro Line 2 Station.
"""

from __future__ import annotations

import math
from typing import Tuple

import numpy as np

from world_grid import WorldGrid

GROUND_Y = -40   # Road level & surrounding flat-world grass level
SIDEWALK_Y = -39  # Sidewalk / plaza / park base level
WATER_Y = -41     # Huangpu River surface level


def river_shore_lujiazui(x: np.ndarray, z: np.ndarray) -> np.ndarray:
    """
    Signed distance function (positive = Lujiazui land, negative = Huangpu River)
    modeling the famous convex 'Lujiazui Spit (陆家嘴嘴尖)' bend where the
    Huangpu River flows north along the west edge and bends sharply eastward
    around the northern tip.
    """
    # West bank edge x_west(z): curves smoothly from -142 at z=+320 out to -160 at z=-50
    t_s = np.clip((z + 50.0) / 370.0, 0.0, 1.0)
    x_west = -160.0 + 18.0 * (t_s ** 1.6)

    # North bank edge z_north(x): curves gently northeastward from -206 at x=-50 to -224 at x=+320
    t_n = np.clip((x + 50.0) / 370.0, 0.0, 1.0)
    z_north = -206.0 - 18.0 * (t_n ** 1.3)

    # Smooth rounded NW corner (radius 92 centered around (-68, -114))
    cx, cz, r_corner = -68.0, -114.0, 92.0
    dx = np.maximum(cx - x, 0.0)
    dz = np.maximum(cz - z, 0.0)

    # Inside NW quadrant relative to corner center: use smooth circular arc
    in_nw = (x < cx) & (z < cz)
    # Signed distance inside land for straight edges
    d_west = x - x_west
    d_north = z - z_north
    d_rect = np.minimum(d_west, d_north)
    d_arc = r_corner - np.sqrt(dx * dx + dz * dz)
    return np.where(in_nw, d_arc, d_rect)


def is_bund_land(x: np.ndarray, z: np.ndarray) -> np.ndarray:
    """Western bank across Huangpu River: The Bund (外滩)."""
    # Slight gentle curve mirroring the river channel
    t_s = np.clip((z + 180.0) / 480.0, 0.0, 1.0)
    bund_edge = -268.0 + 12.0 * np.sin(t_s * math.pi * 0.65)
    return (x <= bund_edge) & (z >= -205)


def build_base_terrain_and_river(g: WorldGrid) -> np.ndarray:
    """
    Build geological strata, Lujiazui peninsula ground, Huangpu River with
    sculpted bed, Binjiang Promenade seawall, and Bund west bank.
    Returns 2D boolean mask `land_mask[z_idx, x_idx]` of Lujiazui peninsula land.
    """
    print("  [Terrain] Generating geological layers & Huangpu River bend...")
    # Base flat-world matching strata (Y = -64..-40)
    g.fill(g.min_x, -64, g.min_z, g.max_x - 1, -64, g.max_z - 1, "bedrock")
    g.fill(g.min_x, -63, g.min_z, g.max_x - 1, -53, g.max_z - 1, "deepslate")
    g.fill(g.min_x, -52, g.min_z, g.max_x - 1, -43, g.max_z - 1, "stone")
    g.fill(g.min_x, -42, g.min_z, g.max_x - 1, -41, g.max_z - 1, "dirt")
    g.fill(g.min_x, -40, g.min_z, g.max_x - 1, -40, g.max_z - 1, "grass_block")

    xs = np.arange(g.min_x, g.max_x, dtype=np.float32)[None, :]
    zs = np.arange(g.min_z, g.max_z, dtype=np.float32)[:, None]

    sd_land = river_shore_lujiazui(xs, zs)
    land_mask = sd_land >= 0.0
    bund_mask = is_bund_land(xs, zs)
    river_mask = (~land_mask) & (~bund_mask)

    # Paint river biome across Huangpu River
    river_id = g.bid("minecraft:river")
    bx_s = np.arange(g.min_x, g.max_x, 4, dtype=np.float32)[None, :] + 2.0
    bz_s = np.arange(g.min_z, g.max_z, 4, dtype=np.float32)[:, None] + 2.0
    b_land = river_shore_lujiazui(bx_s, bz_s) >= 0.0
    b_bund = is_bund_land(bx_s, bz_s)
    g.biomes[(~b_land) & (~b_bund)] = river_id

    # Carve Huangpu River channel (depth varies organically from -48 to -51)
    b_air = g.b("air")
    b_water = g.b("water")
    b_sand = g.b("sand")
    b_gravel = g.b("gravel")
    b_clay = g.b("clay")
    b_pdeep = g.b("polished_deepslate")
    b_sbrick = g.b("stone_bricks")
    b_smooth = g.b("smooth_stone")
    b_andesite = g.b("polished_andesite")
    b_lg_conc = g.b("light_gray_concrete")
    b_slab = g.b("smooth_stone_slab[type=bottom]")
    b_iron = g.b("iron_bars")
    b_oak = g.b("spruce_planks")

    # River bed wave pattern
    bed_noise = (np.sin(xs * 0.07) * np.cos(zs * 0.06) * 1.5).astype(np.int32)
    # Near shoreline shallower
    edge_dist = np.abs(sd_land)
    shallow = river_mask & (edge_dist < 5.0)
    deep_river = river_mask & (~shallow)

    # Clear Y=-40 above river
    g.blocks[GROUND_Y - g.min_y, river_mask] = b_air
    # Fill water from -49 to -41
    for y in range(-49, WATER_Y + 1):
        yi = y - g.min_y
        if y <= -48:
            g.blocks[yi, deep_river] = b_water
            g.blocks[yi, shallow] = b_sand
        else:
            g.blocks[yi, river_mask] = b_water

    # Sculpt river bed at -50 and -51
    bed_y50 = -50 - g.min_y
    g.blocks[bed_y50, river_mask] = np.where(
        bed_noise[river_mask] > 0, b_sand, np.where(bed_noise[river_mask] < 0, b_gravel, b_clay)
    )

    # Lujiazui Urban District Base Pavement (paved city ground inside peninsula)
    city_core = land_mask & (xs < 304) & (zs < 298)
    g.blocks[GROUND_Y - g.min_y, city_core] = b_smooth
    g.blocks[SIDEWALK_Y - g.min_y, city_core] = b_lg_conc

    # Subtle architectural sidewalk grid lines on Lujiazui plazas
    plaza_grid = city_core & (((xs.astype(np.int32) % 8) == 0) | ((zs.astype(np.int32) % 8) == 0))
    g.blocks[SIDEWALK_Y - g.min_y, plaza_grid] = b_andesite

    # ---------------- Binjiang Riverside Promenade (滨江大道亲水长廊) ----------------
    # Seawall edge (0 <= sd_land < 3)
    seawall = (sd_land >= 0.0) & (sd_land < 2.2)
    lower_walk = (sd_land >= 2.2) & (sd_land < 9.5)
    upper_step = (sd_land >= 9.5) & (sd_land < 11.2)
    upper_walk = (sd_land >= 11.2) & (sd_land < 22.0)

    for y in range(-49, -40):
        g.blocks[y - g.min_y, seawall] = b_pdeep
    g.blocks[GROUND_Y - g.min_y, seawall] = b_sbrick
    g.blocks[SIDEWALK_Y - g.min_y, seawall] = b_andesite
    g.blocks[(SIDEWALK_Y + 1) - g.min_y, seawall & (sd_land < 1.15)] = b_iron

    # Lower wooden/stone riverside boardwalk at Y=-40
    g.blocks[SIDEWALK_Y - g.min_y, lower_walk] = b_air
    g.blocks[GROUND_Y - g.min_y, lower_walk] = b_oak
    # Stone trim inlays on boardwalk
    bw_trim = lower_walk & (((xs.astype(np.int32) + zs.astype(np.int32)) % 6) == 0)
    g.blocks[GROUND_Y - g.min_y, bw_trim] = b_smooth

    # Retaining planter step & upper Binjiang granite promenade at Y=-38
    g.blocks[SIDEWALK_Y - g.min_y, upper_step] = b_sbrick
    g.blocks[(SIDEWALK_Y + 1) - g.min_y, upper_step] = b_slab
    g.blocks[SIDEWALK_Y - g.min_y, upper_walk] = b_andesite
    g.blocks[(SIDEWALK_Y + 1) - g.min_y, upper_walk] = b_smooth
    # Decorative granite checker on upper promenade
    up_pat = upper_walk & (((xs.astype(np.int32) // 4 + zs.astype(np.int32) // 4) % 2) == 0)
    g.blocks[(SIDEWALK_Y + 1) - g.min_y, up_pat] = b_lg_conc

    # Binjiang promenade waterfront lamp posts & flowering trees every ~16 blocks along shore
    b_lamp_post = g.b("deepslate_tile_wall")
    b_ochre = g.b("ochre_froglight")
    b_cherry_log = g.b("cherry_log")
    b_cherry_leaf = g.b("cherry_leaves")
    b_oak_log = g.b("oak_log")
    b_oak_leaf = g.b("oak_leaves")
    b_grass = g.b("grass_block")
    b_tulip_r = g.b("red_tulip")
    b_tulip_p = g.b("pink_tulip")
    b_dand = g.b("dandelion")

    # Place riverside trees, lamps, benches along Binjiang upper promenade
    # West edge: z from -110 to +270
    for z_i in range(-105, 265, 14):
        # Find x where sd_land ≈ 16 (middle of upper walk)
        row_sd = sd_land[z_i - g.min_z, :]
        cand = np.where((row_sd >= 15.0) & (row_sd <= 17.5))[0]
        if cand.size == 0:
            continue
        x_i = int(cand[0]) + g.min_x
        if -38 <= z_i <= -14:
            # Keep open sightline at Lujiazui West Rd viewing terrace!
            continue
        # Lamp post near seawall (sd ≈ 2.6)
        lamp_c = np.where((row_sd >= 2.2) & (row_sd <= 3.4))[0]
        if lamp_c.size > 0:
            lx = int(lamp_c[0]) + g.min_x
            for dy in range(1, 5):
                g.set_block(lx, GROUND_Y + dy, z_i, b_iron)
            g.set_block(lx, GROUND_Y + 5, z_i, b_ochre)
            g.set_block(lx, GROUND_Y + 6, z_i, b_slab)
        # Planter & tree on upper walk
        g.fill(x_i - 1, SIDEWALK_Y + 1, z_i - 1, x_i + 1, SIDEWALK_Y + 1, z_i + 1, b_grass)
        g.set_block(x_i - 1, SIDEWALK_Y + 2, z_i, b_tulip_r if (z_i // 14) % 2 == 0 else b_tulip_p)
        g.set_block(x_i + 1, SIDEWALK_Y + 2, z_i, b_dand)
        if (z_i // 14) % 3 == 0:
            _plant_tree(g, x_i, SIDEWALK_Y + 2, z_i, b_cherry_log, b_cherry_leaf, height=5, radius=2)
        else:
            _plant_tree(g, x_i, SIDEWALK_Y + 2, z_i, b_oak_log, b_oak_leaf, height=6, radius=2)

    # North riverside promenade trees & lamps (x from -60 to +280)
    for x_i in range(-55, 280, 16):
        col_sd = sd_land[:, x_i - g.min_x]
        cand = np.where((col_sd >= 14.5) & (col_sd <= 17.0))[0]
        if cand.size == 0:
            continue
        z_i = int(cand[0]) + g.min_z
        lamp_c = np.where((col_sd >= 2.2) & (col_sd <= 3.4))[0]
        if lamp_c.size > 0:
            lz = int(lamp_c[0]) + g.min_z
            for dy in range(1, 5):
                g.set_block(x_i, GROUND_Y + dy, lz, b_iron)
            g.set_block(x_i, GROUND_Y + 5, lz, b_ochre)
            g.set_block(x_i, GROUND_Y + 6, lz, b_slab)
        g.fill(x_i - 1, SIDEWALK_Y + 1, z_i - 1, x_i + 1, SIDEWALK_Y + 1, z_i + 1, b_grass)
        _plant_tree(g, x_i, SIDEWALK_Y + 2, z_i, b_oak_log, b_oak_leaf, height=5, radius=2)

    # ---------------- Scenic Spawn Viewing Balcony at Mouth of Lujiazui West Rd (-154, -26) ----------------
    # Cantilevered marble viewing terrace jutting slightly over Huangpu River with unobstructed view
    # east down Lujiazui West Rd (Oriental Pearl + Mingzhu Ring + IFC + Three-Piece Suite)
    # and west across Huangpu River (Bund Peace Hotel & Customs House Clock Tower)!
    g.fill(-166, -42, -35, -145, -39, -17, "polished_diorite")
    g.fill(-165, -38, -34, -146, -38, -18, "smooth_quartz")
    # Decorative compass inlay right at spawn (-155, -38, -26)
    g.fill(-158, -38, -29, -152, -38, -23, "polished_andesite")
    g.fill(-157, -38, -28, -153, -38, -24, "quartz_bricks")
    g.set_block(-155, -38, -26, "gold_block")
    # Illuminated glass balustrade around west/north/south rim of balcony
    for z_i in range(-34, -17):
        g.set_block(-165, -37, z_i, "cyan_stained_glass_pane")
        if z_i % 4 == 0:
            g.set_block(-165, -38, z_i, "sea_lantern")
    for x_i in range(-165, -146):
        g.set_block(x_i, -37, -34, "cyan_stained_glass_pane")
        g.set_block(x_i, -37, -18, "cyan_stained_glass_pane")
    # Clear air above balcony
    g.fill(-164, -37, -33, -146, -28, -19, "air")
    # Glowing corner pillars on balcony
    for cx, cz in [(-165, -34), (-165, -18), (-147, -34), (-147, -18)]:
        g.fill(cx, -37, cz, cx, -35, cz, "quartz_pillar")
        g.set_block(cx, -34, cz, "ochre_froglight")
        g.set_block(cx, -33, cz, "smooth_quartz_slab[type=bottom]")
    # Wide grand steps leading down east to Binjiang promenade & Lujiazui West Rd
    for z_i in range(-32, -19):
        g.set_block(-145, -38, z_i, "smooth_quartz_stairs[facing=west]")
        g.set_block(-144, -39, z_i, "smooth_quartz")

    # ---------------- Binjiang Waterfront Cafes & Ferry Pier ----------------
    # Modern glass riverside cafe pavilion near (-152, 52)
    _build_riverside_cafe(g, -151, 52)
    _build_riverside_cafe(g, -149, 118)
    # Lujiazui Ferry Pier extending into Huangpu River at (-156..-176, 162..178)
    _build_ferry_pier(g, -155, 170)

    # ---------------- The Bund West Bank & Heritage Skyline (外滩) ----------------
    _build_the_bund(g, bund_mask)

    return land_mask


def _build_riverside_cafe(g: WorldGrid, cx: int, cz: int) -> None:
    """Modern glass Binjiang Promenade riverside pavilion cafe."""
    y0 = SIDEWALK_Y + 1
    g.fill(cx - 5, y0, cz - 7, cx + 5, y0, cz + 7, "spruce_planks")
    g.fill(cx - 4, y0 + 1, cz - 5, cx + 4, y0 + 5, cz + 5, "air")
    g.fill_hollow_box(cx - 4, y0 + 1, cz - 5, cx + 4, y0 + 4, cz + 5, "light_blue_stained_glass")
    # Corner columns
    for dx in (-4, 4):
        for dz in (-5, 5):
            g.fill(cx + dx, y0 + 1, cz + dz, cx + dx, y0 + 5, cz + dz, "dark_oak_log")
    # Overhanging modern white roof with warm interior ceiling glow
    g.fill(cx - 6, y0 + 5, cz - 7, cx + 6, y0 + 5, cz + 7, "smooth_quartz")
    g.fill(cx - 3, y0 + 4, cz - 3, cx + 3, y0 + 4, cz + 3, "ochre_froglight")
    # Open doorway on east side
    g.fill(cx + 4, y0 + 1, cz - 1, cx + 4, y0 + 3, cz + 1, "air")
    # Outdoor umbrellas on river deck
    for dz in (-6, 6):
        g.set_block(cx - 5, y0 + 1, cz + dz, "oak_fence")
        g.set_block(cx - 5, y0 + 2, cz + dz, "oak_fence")
        g.fill(cx - 6, y0 + 3, cz + dz - 1, cx - 4, y0 + 3, cz + dz + 1, "white_carpet")


def _build_ferry_pier(g: WorldGrid, x_shore: int, cz: int) -> None:
    """Lujiazui / Dongchang Rd style Huangpu Ferry Pier."""
    # Wooden pier jutting out into river (x from x_shore-22 to x_shore)
    for px in range(x_shore - 22, x_shore + 1, 5):
        for pz in (cz - 5, cz + 5):
            g.fill(px, -49, pz, px, WATER_Y + 1, pz, "dark_oak_log")
    g.fill(x_shore - 22, WATER_Y + 1, cz - 6, x_shore, WATER_Y + 1, cz + 6, "spruce_planks")
    # Glass canopy waiting hall on pier
    g.fill(x_shore - 18, WATER_Y + 2, cz - 4, x_shore - 5, WATER_Y + 6, cz + 4, "air")
    for px in (x_shore - 18, x_shore - 11, x_shore - 5):
        for pz in (cz - 4, cz + 4):
            g.fill(px, WATER_Y + 2, pz, px, WATER_Y + 5, pz, "iron_block")
    g.fill(x_shore - 19, WATER_Y + 6, cz - 5, x_shore - 4, WATER_Y + 6, cz + 5, "cyan_stained_glass")
    g.fill(x_shore - 16, WATER_Y + 5, cz, x_shore - 7, WATER_Y + 5, cz, "sea_lantern")
    # Railings
    for px in range(x_shore - 22, x_shore - 1):
        g.set_block(px, WATER_Y + 2, cz - 6, "iron_bars")
        g.set_block(px, WATER_Y + 2, cz + 6, "iron_bars")


def _build_the_bund(g: WorldGrid, bund_mask: np.ndarray) -> None:
    """
    Build The Bund (外滩) west bank: elevated granite viewing promenade,
    vintage globe lamps, and iconic European heritage landmarks (Peace Hotel,
    Customs House Clock Tower, HSBC Classical Dome) facing Lujiazui!
    """
    print("  [The Bund] Building western Bund waterfront & heritage landmarks...")
    b_pdeep = g.b("polished_deepslate")
    b_sbrick = g.b("stone_bricks")
    b_smooth = g.b("smooth_stone")
    b_granite = g.b("polished_granite")
    b_iron = g.b("iron_bars")
    b_ochre = g.b("ochre_froglight")
    b_sand = g.b("smooth_sandstone")
    b_ss = g.b("sandstone")
    b_diorite = g.b("polished_diorite")
    b_copper = g.b("waxed_oxidized_copper")
    b_gold = g.b("gold_block")
    b_glass = g.b("gray_stained_glass")
    b_warm_glass = g.b("yellow_stained_glass")
    b_black = g.b("black_concrete")

    # Raise Bund promenade to Y=-38 with floodwall facing east
    for y in range(-48, -38):
        g.blocks[y - g.min_y, bund_mask] = b_sbrick
    g.blocks[-38 - g.min_y, bund_mask] = b_smooth

    # Bund granite waterfront railing & vintage Bund globe streetlamps along eastern edge
    for z in range(-195, 285):
        row = np.where(bund_mask[z - g.min_z, :])[0]
        if row.size == 0:
            continue
        x_edge = int(row[-1]) + g.min_x
        g.fill(x_edge - 2, -48, z, x_edge, -39, z, b_pdeep)
        g.fill(x_edge - 10, -38, z, x_edge, -38, z, b_granite)
        g.set_block(x_edge, -37, z, b_iron)
        if z % 12 == 0:
            # Vintage Bund triple-globe lamp post
            for dy in range(1, 6):
                g.set_block(x_edge - 1, -38 + dy, z, b_iron)
            g.set_block(x_edge - 1, -32, z, b_ochre)
            g.set_block(x_edge - 1, -33, z - 1, b_ochre)
            g.set_block(x_edge - 1, -33, z + 1, b_ochre)
        # Zhongshan East 1st Road behind Bund promenade
        g.fill(x_edge - 20, -39, z, x_edge - 12, -39, z, b_black)
        g.fill(x_edge - 20, -38, z, x_edge - 12, -38, z, "air")
        if z % 6 < 3:
            g.set_block(x_edge - 16, -39, z, "white_concrete")

    # Helper for classical European Bund facade along west edge (X = -319..-294)
    def build_heritage_block(z0: int, z1: int, h: int, wall_blk: int, trim_blk: int):
        x0, x1 = -319, -295
        y0 = -38
        g.fill(x0, y0, z0, x1, y0 + h, z1, wall_blk)
        # Stone cornice bands & warm glowing golden heritage windows facing East (+X)
        for y in range(y0 + 2, y0 + h - 2):
            rel = (y - y0) % 5
            if rel == 0:
                g.fill(x1, y, z0, x1 + 1, y, z1, trim_blk)
            elif rel in (2, 3):
                for z in range(z0 + 2, z1 - 1, 4):
                    g.set_block(x1, y, z, b_warm_glass if (y + z) % 3 != 0 else b_glass)
                    g.set_block(x1, y, z + 1, b_warm_glass if (y + z) % 3 != 0 else b_glass)
                    g.set_block(x1 - 1, y, z, b_ochre)
        # Golden heritage night floodlighting along base & roofline
        for z in range(z0 + 2, z1 - 1, 5):
            g.set_block(x1 + 1, y0, z, b_ochre)
            g.set_block(x1, y0 + h, z, b_ochre)

    # 1. Flanking North Bund Heritage Buildings (Z = -180..-72)
    build_heritage_block(-175, -125, 26, b_sand, b_diorite)
    build_heritage_block(-122, -74, 30, b_ss, b_diorite)

    # 2. Fairmont Peace Hotel (和平饭店, Z = -68..-8): Art Deco Granite + Iconic Green Copper Pyramid Roof!
    build_heritage_block(-68, -8, 34, b_diorite, b_sand)
    # Stepped green oxidized copper pyramid roof on top (Y = -4 to +18)
    cx_p, cz_p, y_roof = -305, -38, -4
    for dy in range(22):
        rx = max(1, int(round(10 * (1.0 - dy / 22.0))))
        rz = max(1, int(round(14 * (1.0 - dy / 22.0))))
        g.fill(cx_p - rx, y_roof + dy, cz_p - rz, cx_p + rx, y_roof + dy, cz_p + rz, b_copper)
        if dy % 4 == 0:
            g.set_block(cx_p + rx, y_roof + dy, cz_p - rz, b_ochre)
            g.set_block(cx_p + rx, y_roof + dy, cz_p + rz, b_ochre)
    g.fill(cx_p, y_roof + 22, cz_p, cx_p, y_roof + 27, cz_p, b_gold)

    # 3. Shanghai Customs House (上海海关大楼, Z = 0..64): Classical Facade + Famous Clock Tower!
    build_heritage_block(0, 64, 32, b_sand, b_diorite)
    # Towering Clock Tower rising from center of Customs House (Y = -6..+24)
    cx_c, cz_c, y_ct = -303, 32, -6
    g.fill(cx_c - 7, y_ct, cz_c - 7, cx_c + 7, y_ct + 20, cz_c + 7, b_sand)
    # Illuminated 4-sided giant golden clock face at Y = +6..+12!
    for dy in range(11, 18):
        for dz in range(-3, 4):
            if (dy - 14) ** 2 + dz ** 2 <= 10:
                g.set_block(cx_c + 7, y_ct + dy, cz_c + dz, b_ochre)
                g.set_block(cx_c - 7, y_ct + dy, cz_c + dz, b_ochre)
    # Clock hands in black concrete
    g.fill(cx_c + 8, y_ct + 14, cz_c, cx_c + 8, y_ct + 16, cz_c, b_black)
    g.fill(cx_c + 8, y_ct + 14, cz_c, cx_c + 8, y_ct + 14, cz_c + 2, b_black)
    # Stepped belfry & green copper spire
    g.fill(cx_c - 5, y_ct + 21, cz_c - 5, cx_c + 5, y_ct + 26, cz_c + 5, b_diorite)
    for dy in range(8):
        r = max(1, 5 - dy // 2)
        g.fill(cx_c - r, y_ct + 27 + dy, cz_c - r, cx_c + r, y_ct + 27 + dy, cz_c + r, b_copper)
    g.fill(cx_c, y_ct + 35, cz_c, cx_c, y_ct + 40, cz_c, b_gold)

    # 4. Former HSBC Building / SPD Bank (原汇丰银行大楼, Z = 72..148): Classical Colonade + Hemispherical Dome!
    build_heritage_block(72, 148, 30, b_diorite, b_smooth)
    # Drum + majestic green copper dome centered at (-304, -8, 110)
    g.draw_cylinder(-304, 110, -8, -2, 11, b_diorite)
    g.draw_sphere(-304, -2, 110, 11.0, b_copper, hollow=False, y_scale=0.85)
    # Keep only upper hemisphere above Y=-2
    g.fill(-317, -14, 97, -291, -9, 123, b_diorite)
    g.fill(-305, 7, 109, -303, 12, 111, b_ochre)
    g.fill(-304, 13, 110, -304, 17, 110, b_gold)

    # 5. South Bund Heritage Row (Z = 154..265)
    build_heritage_block(154, 206, 28, b_ss, b_diorite)
    build_heritage_block(210, 265, 25, b_sand, b_granite)


def build_cruise_ships(g: WorldGrid) -> None:
    """Build 3 detailed sightseeing cruise ships & ferries on the Huangpu River."""
    print("  [River] Building Huangpu River sightseeing cruise ships & ferry...")
    y = WATER_Y

    # --- Ship 1: "水晶公主号" Modern Illuminated Glass Catamaran Cruise at (-212, -32) facing North ---
    cx, cz = -212, -32
    for dz in range(-20, 21):
        # Sleek tapered hull width
        w = int(round(6.5 * (1.0 - max(0.0, (abs(dz) - 11.0) / 10.0) ** 1.5)))
        if w < 1:
            continue
        # Lower hull + cyan LED waterline glow
        g.fill(cx - w, y - 1, cz + dz, cx + w, y, cz + dz, "white_concrete")
        g.set_block(cx - w, y, cz + dz, "sea_lantern" if dz % 3 == 0 else "cyan_concrete")
        g.set_block(cx + w, y, cz + dz, "sea_lantern" if dz % 3 == 0 else "cyan_concrete")
        # Deck 1 panoramic cabin
        if -15 <= dz <= 16:
            w1 = max(2, w - 1)
            g.fill(cx - w1, y + 1, cz + dz, cx + w1, y + 3, cz + dz, "light_blue_stained_glass")
            g.fill(cx - w1 + 1, y + 1, cz + dz, cx + w1 - 1, y + 2, cz + dz, "air")
            g.fill(cx - w1 + 1, y + 3, cz + dz, cx + w1 - 1, y + 3, cz + dz, "ochre_froglight" if dz % 4 == 0 else "smooth_quartz")
            g.fill(cx - w, y + 4, cz + dz, cx + w, y + 4, cz + dz, "white_concrete")
        # Deck 2 upper lounge & open viewing stern
        if -11 <= dz <= 10:
            w2 = max(2, w - 2)
            g.fill(cx - w2, y + 5, cz + dz, cx + w2, y + 7, cz + dz, "cyan_stained_glass")
            g.fill(cx - w2 + 1, y + 5, cz + dz, cx + w2 - 1, y + 6, cz + dz, "air")
            g.fill(cx - w2, y + 8, cz + dz, cx + w2, y + 8, cz + dz, "white_concrete")
            g.set_block(cx - w2, y + 9, cz + dz, "glass_pane")
            g.set_block(cx + w2, y + 9, cz + dz, "glass_pane")
            if dz % 5 == 0:
                g.set_block(cx, y + 7, cz + dz, "sea_lantern")
    # Captain bridge & radar mast
    g.fill(cx - 2, y + 9, cz - 8, cx + 2, y + 10, cz - 4, "light_blue_stained_glass")
    g.fill(cx - 2, y + 11, cz - 8, cx + 2, y + 11, cz - 4, "white_concrete")
    g.fill(cx, y + 12, cz - 6, cx, y + 16, cz - 6, "iron_bars")
    g.set_block(cx, y + 17, cz - 6, "sea_lantern")
    # White water wake trailing behind stern (+Z)
    for dz in range(21, 34):
        spread = (dz - 20) // 3
        g.set_block(cx - 2 - spread, y, cz + dz, "white_stained_glass")
        g.set_block(cx + 2 + spread, y, cz + dz, "white_stained_glass")

    # --- Ship 2: "浦江龙船" Golden Traditional Chinese Dragon Cruise at (-216, 98) facing South ---
    cx, cz = -216, 98
    for dz in range(-18, 19):
        w = int(round(6.0 * (1.0 - max(0.0, (abs(dz) - 10.0) / 9.0) ** 1.5)))
        if w < 1:
            continue
        g.fill(cx - w, y - 1, cz + dz, cx + w, y, cz + dz, "red_concrete")
        g.set_block(cx - w, y, cz + dz, "gold_block")
        g.set_block(cx + w, y, cz + dz, "gold_block")
        if -12 <= dz <= 12:
            w1 = max(2, w - 1)
            g.fill(cx - w1, y + 1, cz + dz, cx + w1, y + 3, cz + dz, "yellow_stained_glass")
            g.fill(cx - w1 + 1, y + 1, cz + dz, cx + w1 - 1, y + 2, cz + dz, "air")
            g.fill(cx - w, y + 4, cz + dz, cx + w, y + 4, cz + dz, "gold_block")
            if dz % 3 == 0:
                g.set_block(cx - w, y + 3, cz + dz, "ochre_froglight")
                g.set_block(cx + w, y + 3, cz + dz, "ochre_froglight")
        if -8 <= dz <= 8:
            w2 = max(2, w - 2)
            g.fill(cx - w2, y + 5, cz + dz, cx + w2, y + 7, cz + dz, "red_concrete")
            g.fill(cx - w2 - 1, y + 8, cz + dz, cx + w2 + 1, y + 8, cz + dz, "gold_block")
            g.fill(cx - w2 + 1, y + 9, cz + dz, cx + w2 - 1, y + 9, cz + dz, "shroomlight")
    # Upturned dragon prow at +Z
    for step in range(5):
        g.fill(cx - 1, y + 1 + step, cz + 17 + step, cx + 1, y + 2 + step, cz + 17 + step, "gold_block")
    g.set_block(cx, y + 6, cz + 22, "shroomlight")

    # --- Ship 3: Classic Shanghai Commuter Ferry ("沪航客") near Ferry Pier (-195, 170) ---
    cx, cz = -195, 170
    g.fill(cx - 8, y - 1, cz - 4, cx + 8, y, cz + 4, "blue_concrete")
    g.fill(cx - 9, y, cz - 3, cx + 9, y, cz + 3, "white_concrete")
    g.fill(cx - 7, y + 1, cz - 3, cx + 7, y + 3, cz + 3, "light_blue_stained_glass")
    g.fill(cx - 6, y + 1, cz - 2, cx + 6, y + 2, cz + 2, "air")
    g.fill(cx - 7, y + 4, cz - 3, cx + 7, y + 4, cz + 3, "white_concrete")
    g.fill(cx - 4, y + 5, cz - 2, cx + 4, y + 6, cz + 2, "blue_stained_glass")
    g.fill(cx - 4, y + 7, cz - 2, cx + 4, y + 7, cz + 2, "white_concrete")
    g.set_block(cx, y + 6, cz, "sea_lantern")


def _draw_road_segment(
    g: WorldGrid,
    x0: float,
    z0: float,
    x1: float,
    z1: float,
    width: int = 14,
    has_median: bool = False,
) -> None:
    """
    Draw a realistic multi-lane urban avenue at GROUND_Y (-40) with cleared air above,
    white dashed lane lines, yellow centerline or landscaped median, curbs, and streetlamps.
    """
    half = width / 2.0
    vx, vz = x1 - x0, z1 - z0
    length = math.hypot(vx, vz)
    if length < 1.0:
        return
    ux, uz = vx / length, vz / length
    nx, nz = -uz, ux  # left normal

    min_bx = max(g.min_x, int(math.floor(min(x0, x1) - half - 4)))
    max_bx = min(g.max_x - 1, int(math.ceil(max(x0, x1) + half + 4)))
    min_bz = max(g.min_z, int(math.floor(min(z0, z1) - half - 4)))
    max_bz = min(g.max_z - 1, int(math.ceil(max(z0, z1) + half + 4)))

    xs = np.arange(min_bx, max_bx + 1, dtype=np.float32)[None, :]
    zs = np.arange(min_bz, max_bz + 1, dtype=np.float32)[:, None]

    proj = (xs - x0) * ux + (zs - z0) * uz
    lat = (xs - x0) * nx + (zs - z0) * nz
    in_len = (proj >= -1.0) & (proj <= length + 1.0)
    in_road = in_len & (np.abs(lat) <= half)
    in_curb = in_len & (np.abs(lat) > half) & (np.abs(lat) <= half + 1.2)

    b_asphalt = g.b("gray_concrete")
    b_dark_asp = g.b("black_concrete")
    b_white = g.b("white_concrete")
    b_yellow = g.b("yellow_concrete")
    b_curb = g.b("polished_andesite")
    b_air = g.b("air")
    b_grass = g.b("grass_block")

    iy_road = GROUND_Y - g.min_y
    iy_side = SIDEWALK_Y - g.min_y
    sl_r = g.blocks[iy_road, min_bz - g.min_z : max_bz - g.min_z + 1, min_bx - g.min_x : max_bx - g.min_x + 1]
    sl_s = g.blocks[iy_side, min_bz - g.min_z : max_bz - g.min_z + 1, min_bx - g.min_x : max_bx - g.min_x + 1]
    sl_s2 = g.blocks[iy_side + 1, min_bz - g.min_z : max_bz - g.min_z + 1, min_bx - g.min_x : max_bx - g.min_x + 1]

    # Clear sidewalk layer above road
    sl_s[in_road] = b_air
    sl_s2[in_road] = b_air

    # Textured asphalt base
    asp_tex = (((xs.astype(np.int32) * 3 + zs.astype(np.int32) * 7) % 11) == 0)
    sl_r[in_road] = np.where(asp_tex[in_road], b_dark_asp, b_asphalt)

    # Centerline / median
    if has_median:
        med = in_len & (np.abs(lat) <= 1.6)
        sl_r[med] = b_curb
        sl_s[med] = b_grass
        # Lane dashes on both sides of median
        dash = in_len & ((np.floor(proj) % 7) < 3) & (np.abs(np.abs(lat) - (half * 0.58)) < 0.55)
        sl_r[dash] = b_white
    else:
        center = in_len & (np.abs(lat) < 0.55)
        sl_r[center] = b_yellow
        dash = in_len & ((np.floor(proj) % 6) < 3) & (np.abs(np.abs(lat) - (half * 0.52)) < 0.52)
        sl_r[dash] = b_white

    # Crosswalks near ends
    for cw_pos in (5.0, length - 5.0):
        cw = (
            in_road
            & (np.abs(proj - cw_pos) <= 2.2)
            & ((np.floor(lat + 50.0) % 2) == 0)
            & (np.abs(lat) > (2.0 if has_median else 0.8))
        )
        sl_r[cw] = b_white

    # Curbs
    sl_s[in_curb] = b_curb

    # Streetlamps along both sides every 18 blocks (and ginkgo trees in median!)
    steps = int(length // 18)
    for i in range(1, steps):
        d = i * 18.0
        for side in (-1.0, 1.0):
            lx = int(round(x0 + ux * d + nx * side * (half + 1.5)))
            lz = int(round(z0 + uz * d + nz * side * (half + 1.5)))
            if g.get_block(lx, GROUND_Y, lz) == g.b("water"):
                continue
            for dy in range(1, 7):
                g.set_block(lx, SIDEWALK_Y + dy, lz, "iron_bars")
            # Arm reaching over road
            ax = int(round(lx - nx * side))
            az = int(round(lz - nz * side))
            g.set_block(ax, SIDEWALK_Y + 6, az, "smooth_stone_slab[type=top]")
            g.set_block(ax, SIDEWALK_Y + 5, az, "end_rod[facing=down]")
        if has_median and i % 2 == 1:
            mx = int(round(x0 + ux * d))
            mz = int(round(z0 + uz * d))
            _plant_tree(g, mx, SIDEWALK_Y + 1, mz, g.b("birch_log"), g.b("oak_leaves"), height=5, radius=2)


def _draw_car(g: WorldGrid, x: int, z: int, axis: str, color: str) -> None:
    """Draw a crisp 5x3 voxel car or Shanghai taxi on the road at GROUND_Y+1."""
    y = GROUND_Y + 1
    b_body = g.b(color)
    b_wheel = g.b("black_concrete")
    b_win = g.b("light_blue_stained_glass")
    b_head = g.b("ochre_froglight")
    b_tail = g.b("red_concrete")

    if axis in ("x+", "x-"):
        s = 1 if axis == "x+" else -1
        g.fill(x - 2, y, z - 1, x + 2, y, z + 1, b_body)
        g.fill(x - 1, y + 1, z - 1, x + 1, y + 1, z + 1, b_win)
        g.fill(x - 1, y + 1, z, x + 1, y + 1, z, b_body)
        for wx in (-1, 1):
            for wz in (-1, 1):
                g.set_block(x + wx, y, z + wz, b_wheel)
        g.set_block(x + 2 * s, y, z - 1, b_head)
        g.set_block(x + 2 * s, y, z + 1, b_head)
        g.set_block(x - 2 * s, y, z - 1, b_tail)
        g.set_block(x - 2 * s, y, z + 1, b_tail)
    else:
        s = 1 if axis == "z+" else -1
        g.fill(x - 1, y, z - 2, x + 1, y, z + 2, b_body)
        g.fill(x - 1, y + 1, z - 1, x + 1, y + 1, z + 1, b_win)
        g.fill(x, y + 1, z - 1, x, y + 1, z + 1, b_body)
        for wx in (-1, 1):
            for wz in (-1, 1):
                g.set_block(x + wx, y, z + wz, b_wheel)
        g.set_block(x - 1, y, z + 2 * s, b_head)
        g.set_block(x + 1, y, z + 2 * s, b_head)
        g.set_block(x - 1, y, z - 2 * s, b_tail)
        g.set_block(x + 1, y, z - 2 * s, b_tail)


def _draw_tour_bus(g: WorldGrid, x: int, z: int) -> None:
    """Classic Shanghai Red Double-Decker Sightseeing Bus (都市观光巴士)."""
    y = GROUND_Y + 1
    g.fill(x - 4, y, z - 1, x + 4, y + 1, z + 1, "red_concrete")
    g.fill(x - 3, y + 1, z - 1, x + 3, y + 1, z + 1, "light_blue_stained_glass")
    g.fill(x - 4, y + 2, z - 1, x + 4, y + 2, z + 1, "red_concrete")
    g.fill(x - 3, y + 3, z - 1, x + 3, y + 3, z + 1, "glass_pane")
    g.fill(x - 3, y + 3, z, x + 3, y + 3, z, "air")
    for wx in (-3, 2):
        for wz in (-1, 1):
            g.set_block(x + wx, y, z + wz, "black_concrete")
    g.set_block(x + 4, y, z - 1, "ochre_froglight")
    g.set_block(x + 4, y, z + 1, "ochre_froglight")


def build_road_network_and_mingzhu_ring(g: WorldGrid) -> None:
    """
    Build Lujiazui's complete road grid, the iconic Mingzhu Ring Roundabout &
    Elevated Circular Pedestrian Overpass (明珠环天桥) + 5 radial skybridge arms,
    the Three-Piece Suite upward photo plaza, and lively road traffic!
    """
    print("  [Roads] Building Century Avenue, Lujiazui Ring Rd, Mingzhu Ring Overpass...")

    # 1. Century Avenue (世纪大道, 8-lane landscaped grand boulevard ESE from Roundabout)
    _draw_road_segment(g, 24, 8, 306, 108, width=20, has_median=True)

    # 2. Lujiazui West Road (陆家嘴西路, from Binjiang viewing terrace to Roundabout)
    _draw_road_segment(g, -142, -26, -24, -10, width=14, has_median=False)

    # 3. Fenghe Road (丰和路, North-South between Oriental Pearl & Central Green)
    _draw_road_segment(g, -30, -196, -26, -26, width=12, has_median=False)

    # 4. Lujiazui Ring Road North Loop (陆家嘴环路北段, along north edge of Central Green)
    _draw_road_segment(g, -30, -124, 172, -124, width=13, has_median=False)
    _draw_road_segment(g, 172, -195, 172, 62, width=13, has_median=False)

    # 5. Middle Yincheng Road & Dongtai Road (银城中路 / 东泰路)
    _draw_road_segment(g, 82, 30, 82, 274, width=13, has_median=False)
    _draw_road_segment(g, 165, 60, 165, 274, width=13, has_median=False)
    _draw_road_segment(g, 238, -195, 238, 274, width=12, has_median=False)

    # 6. Huayuanshiqiao Road (花园石桥路, right between Jin Mao/SWFC and Shanghai Tower/Citigroup!)
    _draw_road_segment(g, -132, 156, 306, 156, width=14, has_median=False)

    # 7. Fucheng Road (富城路, behind Binjiang Promenade along waterfront towers)
    _draw_road_segment(g, -122, -105, -122, 268, width=12, has_median=False)

    # 8. South Ring Connector (东昌路方向)
    _draw_road_segment(g, -122, 266, 290, 266, width=13, has_median=False)

    # 9. Link South from Roundabout past IFC & Super Brand Mall
    _draw_road_segment(g, -42, 14, -42, 266, width=12, has_median=False)

    # ---------------- Mingzhu Roundabout (陆家嘴环岛转盘 at 0, 0) ----------------
    # Clear asphalt circle radius 29
    g.draw_cylinder(0, 0, SIDEWALK_Y, SIDEWALK_Y + 2, 29.0, "air")
    g.draw_cylinder(0, 0, GROUND_Y, GROUND_Y, 29.5, "gray_concrete")
    # Dashed circular lane rings
    for deg in range(0, 360, 6):
        rad = math.radians(deg)
        for r in (20.0, 25.0):
            if (deg // 6) % 2 == 0:
                g.set_block(int(round(math.cos(rad) * r)), GROUND_Y, int(round(math.sin(rad) * r)), "white_concrete")

    # Central Roundabout Landscaped Island (radius 15)
    g.draw_cylinder(0, 0, SIDEWALK_Y, SIDEWALK_Y, 15.0, "polished_andesite")
    g.draw_cylinder(0, 0, SIDEWALK_Y, SIDEWALK_Y, 13.8, "grass_block")
    # Concentric floral rings
    g.draw_cylinder(0, 0, SIDEWALK_Y + 1, SIDEWALK_Y + 1, 12.5, "red_tulip", r_inner=11.4)
    g.draw_cylinder(0, 0, SIDEWALK_Y + 1, SIDEWALK_Y + 1, 10.2, "dandelion", r_inner=9.2)
    # Tiered illuminated fountain pool in center of roundabout
    g.draw_cylinder(0, 0, SIDEWALK_Y, SIDEWALK_Y + 1, 8.0, "smooth_quartz")
    g.draw_cylinder(0, 0, SIDEWALK_Y + 1, SIDEWALK_Y + 1, 6.8, "water")
    g.draw_cylinder(0, 0, SIDEWALK_Y, SIDEWALK_Y, 6.8, "sea_lantern", r_inner=5.0)
    # Central modern sculpture & water jet
    g.draw_cylinder(0, 0, SIDEWALK_Y + 1, SIDEWALK_Y + 3, 2.2, "smooth_quartz")
    g.fill(0, SIDEWALK_Y + 4, 0, 0, SIDEWALK_Y + 8, 0, "water")
    g.set_block(0, SIDEWALK_Y + 3, 0, "sea_lantern")

    # ---------------- Mingzhu Ring Elevated Pedestrian Overpass (明珠环环形天桥 at Y=-31) ----------------
    deck_y = -31  # 9 blocks above road!
    # Structural curved girder underside (Y = -32) & glowing LED ring underglow
    g.draw_cylinder(0, 0, deck_y - 1, deck_y - 1, 30.8, "white_concrete", r_inner=21.2)
    g.draw_cylinder(0, 0, deck_y - 1, deck_y - 1, 26.5, "sea_lantern", r_inner=25.5)
    # Sleek pedestrian walkway deck (Y = -31)
    g.draw_cylinder(0, 0, deck_y, deck_y, 31.5, "smooth_quartz", r_inner=20.5)
    g.draw_cylinder(0, 0, deck_y, deck_y, 28.5, "light_gray_concrete", r_inner=23.5)
    # Continuous glass railings on inner and outer edge (Y = -30)
    g.draw_cylinder(0, 0, deck_y + 1, deck_y + 1, 31.5, "cyan_stained_glass_pane", r_inner=30.6)
    g.draw_cylinder(0, 0, deck_y + 1, deck_y + 1, 21.4, "cyan_stained_glass_pane", r_inner=20.5)
    # Clear headroom on the ring bridge
    g.draw_cylinder(0, 0, deck_y + 1, deck_y + 5, 30.3, "air", r_inner=21.7)

    # Sculptural white piers supporting the circular ring (12 radial columns resting cleanly on medians/edge)
    for i in range(12):
        ang = math.radians(i * 30 + 15)
        px = int(round(math.cos(ang) * 26.0))
        pz = int(round(math.sin(ang) * 26.0))
        # Twin V-pier silhouette
        g.fill(px - 1, GROUND_Y, pz - 1, px + 1, deck_y - 2, pz + 1, "smooth_quartz")
        g.set_block(px, deck_y - 2, pz, "sea_lantern")
        # Modern curved arched light canopy over alternating ring bays
        if i % 2 == 0:
            for dr in np.linspace(21.5, 30.5, 10):
                cx_a = int(round(math.cos(ang) * dr))
                cz_a = int(round(math.sin(ang) * dr))
                arch_h = int(round(4.0 + 1.5 * math.sin((dr - 21.5) / 9.0 * math.pi)))
                g.set_block(cx_a, deck_y + arch_h, cz_a, "white_concrete")
            # Vertical canopy posts
            for r_post in (21.5, 30.5):
                ax = int(round(math.cos(ang) * r_post))
                az = int(round(math.sin(ang) * r_post))
                g.fill(ax, deck_y + 1, az, ax, deck_y + 4, az, "quartz_pillar")
                g.set_block(ax, deck_y + 4, az, "end_rod[facing=down]")

    # 5 Iconic Radial Elevated Skybridge Arms branching off Mingzhu Ring!
    def build_skybridge_arm(x0: float, z0: float, x1: float, z1: float, add_stairs_end: bool = True):
        # Underside girder + walkway deck + glass railings
        g.draw_line_2d(x0, z0, x1, z1, deck_y - 1, 6.0, "white_concrete")
        g.draw_line_2d(x0, z0, x1, z1, deck_y - 1, 1.4, "sea_lantern")
        g.draw_line_2d(x0, z0, x1, z1, deck_y, 7.2, "smooth_quartz")
        g.draw_line_2d(x0, z0, x1, z1, deck_y + 1, 7.2, "cyan_stained_glass_pane")
        g.draw_line_2d(x0, z0, x1, z1, deck_y + 1, 5.2, "air", y_top=deck_y + 4)
        # Support columns every 16 blocks
        vx, vz = x1 - x0, z1 - z0
        dist = math.hypot(vx, vz)
        for d in np.arange(14.0, dist - 4.0, 16.0):
            px = int(round(x0 + vx * (d / dist)))
            pz = int(round(z0 + vz * (d / dist)))
            g.fill(px - 1, GROUND_Y, pz - 1, px + 1, deck_y - 2, pz + 1, "smooth_quartz")
        # Descending stairs / escalator ramp at destination
        if add_stairs_end:
            ux, uz = vx / max(dist, 1e-4), vz / max(dist, 1e-4)
            for s in range(1, 9):
                sy = deck_y - s
                sx = x1 + ux * (s * 1.35)
                sz = z1 + uz * (s * 1.35)
                g.draw_line_2d(sx - uz * 2.2, sz + ux * 2.2, sx + uz * 2.2, sz - ux * 2.2, sy, 2.0, "smooth_quartz")
                g.draw_line_2d(sx - uz * 2.2, sz + ux * 2.2, sx + uz * 2.2, sz - ux * 2.2, sy + 1, 2.0, "air", y_top=sy + 4)

    # Arm 1: NW toward Oriental Pearl Tower Plaza
    build_skybridge_arm(-18, -18, -48, -48, add_stairs_end=True)
    # Arm 2: SW directly into Super Brand Mall 2nd Floor Terrace
    build_skybridge_arm(-26, 8, -51, 10, add_stairs_end=False)
    # Arm 3: South to IFC Mall & Apple Store Plaza
    build_skybridge_arm(0, 26, 0, 44, add_stairs_end=True)
    # Arm 4: NE directly into Lujiazui Central Green
    build_skybridge_arm(24, -14, 44, -24, add_stairs_end=True)
    # Arm 5: SE Elevated Skywalk ("陆家嘴二层步廊") sweeping past IFC toward Jin Mao & Three-Piece Suite!
    build_skybridge_arm(22, 18, 76, 50, add_stairs_end=False)
    build_skybridge_arm(76, 50, 106, 72, add_stairs_end=True)

    # ---------------- Three-Piece Suite Iconic Upward Photo Spot (三件套仰拍打卡点) ----------------
    # Located right in the center of Jin Mao (125,92), SWFC (205,125), Shanghai Tower (115,195)
    px, pz = 152, 146
    g.draw_cylinder(px, pz, SIDEWALK_Y, SIDEWALK_Y, 9.0, "polished_diorite")
    g.draw_cylinder(px, pz, SIDEWALK_Y, SIDEWALK_Y, 7.5, "smooth_quartz")
    g.draw_cylinder(px, pz, SIDEWALK_Y, SIDEWALK_Y, 6.2, "polished_blackstone", r_inner=5.2)
    g.draw_cylinder(px, pz, SIDEWALK_Y, SIDEWALK_Y, 3.2, "gold_block", r_inner=2.2)
    g.set_block(px, SIDEWALK_Y, pz, "sea_lantern")
    # 4 glowing compass pointers
    for dx, dz in [(4, 0), (-4, 0), (0, 4), (0, -4)]:
        g.set_block(px + dx, SIDEWALK_Y, pz + dz, "ochre_froglight")

    # ---------------- Lively Shanghai Road Traffic ----------------
    car_specs = [
        # Century Avenue traffic
        (56, 25, "x+", "cyan_concrete"),     # Shanghai turquoise taxi!
        (98, 41, "x+", "white_concrete"),
        (140, 56, "x+", "black_concrete"),
        (190, 62, "x-", "yellow_concrete"),  # Shanghai yellow taxi!
        (115, 36, "x-", "blue_concrete"),
        # Huayuanshiqiao Road traffic
        (-85, 159, "x+", "cyan_concrete"),
        (10, 159, "x+", "white_concrete"),
        (60, 153, "x-", "black_concrete"),
        (185, 159, "x+", "red_concrete"),
        # Lujiazui West Road
        (-95, -20, "x+", "cyan_concrete"),
        (-62, -17, "x-", "white_concrete"),
        # Yincheng Middle Road
        (85, 110, "z+", "black_concrete"),
        (79, 200, "z-", "cyan_concrete"),
        (168, 120, "z+", "white_concrete"),
        (162, 195, "z-", "yellow_concrete"),
        # Fucheng Road waterfront
        (-119, 30, "z+", "cyan_concrete"),
        (-125, 110, "z-", "white_concrete"),
    ]
    for cx, cz, axis, col in car_specs:
        _draw_car(g, cx, cz, axis, col)
    # Iconic Red Double-Decker Sightseeing Bus near Mingzhu Ring & Oriental Pearl
    _draw_tour_bus(g, -78, -22)
    _draw_tour_bus(g, 130, 159)


def _plant_tree(
    g: WorldGrid,
    x: int,
    y0: int,
    z: int,
    log_blk: int,
    leaf_blk: int,
    height: int = 6,
    radius: int = 2,
    willow: bool = False,
) -> None:
    """Handcrafted lush urban tree (persistent leaves automatically applied by WorldGrid)."""
    for dy in range(height):
        g.set_block(x, y0 + dy, z, log_blk)
    cy = y0 + height
    for oy in range(-1, radius + 1):
        r_layer = radius if oy <= 0 else max(1, radius - oy)
        for oz in range(-r_layer, r_layer + 1):
            for ox in range(-r_layer, r_layer + 1):
                if ox * ox + oz * oz <= r_layer * r_layer + 1:
                    if not (oy == -1 and ox == 0 and oz == 0):
                        g.set_block(x + ox, cy + oy, z + oz, leaf_blk)
    if willow:
        # Graceful hanging willow tendrils
        for oz in range(-radius, radius + 1):
            for ox in range(-radius, radius + 1):
                d2 = ox * ox + oz * oz
                if radius * radius - 1 <= d2 <= radius * radius + 1:
                    hang = 2 + ((abs(ox * 3 + oz * 5)) % 3)
                    for hy in range(1, hang + 1):
                        g.set_block(x + ox, cy - 1 - hy, z + oz, leaf_blk)


def build_central_green(g: WorldGrid) -> None:
    """
    Build Lujiazui Central Green (陆家嘴中心绿地, X=36..162, Z=-114..+4):
    - Emerald rolling lawns & meadow biome
    - Sculpted Central Lake shaped organically with fountains & lily pads
    - Iconic White Tensioned-Membrane Sail Pavilion (白帆篷房)
    - Preserved Historic Chen Guichun Residence (陈桂春住宅 / 吴昌硕纪念馆)
    - Curved stone/wooden bridges, walking paths, weeping willows & cherry blossoms!
    """
    print("  [Park] Building Lujiazui Central Green (lake, sail pavilion, heritage house)...")
    x0, x1 = 36, 162
    z0, z1 = -114, 4
    g.set_biome_rect(x0, z0, x1, z1, "minecraft:meadow")

    b_grass = g.b("grass_block")
    b_dirt = g.b("dirt")
    b_water = g.b("water")
    b_sand = g.b("sand")
    b_path = g.b("smooth_sandstone")
    b_path2 = g.b("sandstone")
    b_sea = g.b("sea_lantern")
    b_lily = g.b("lily_pad")
    b_short = g.b("short_grass")

    # Fill park lawn with gentle organic rolling hills (Y = -39 to -36)
    xs = np.arange(x0, x1 + 1, dtype=np.float32)[None, :]
    zs = np.arange(z0, z1 + 1, dtype=np.float32)[:, None]

    # Organic kidney/Pudong-shaped Central Lake centered around (98, -56)
    lx = (xs - 98.0) / 34.0
    lz = (zs + 56.0) / 25.0
    lake_shape = (lx ** 2 + lz ** 2) - 0.30 * np.sin(lx * 2.5 + lz * 1.4) + 0.22 * np.cos(lz * 2.2)
    in_lake = lake_shape < 0.72
    near_shore = (~in_lake) & (lake_shape < 0.92)

    # Clear previous urban pavement inside park
    g.fill(x0, SIDEWALK_Y, z0, x1, SIDEWALK_Y + 6, z1, "air")

    # Gentle sculpted hills around perimeter of lake
    hill = (
        1.6 * np.exp(-((xs - 62.0) ** 2 + (zs + 88.0) ** 2) / 360.0)
        + 2.2 * np.exp(-((xs - 138.0) ** 2 + (zs + 82.0) ** 2) / 420.0)
        + 1.8 * np.exp(-((xs - 132.0) ** 2 + (zs + 16.0) ** 2) / 380.0)
        + 1.4 * np.exp(-((xs - 60.0) ** 2 + (zs + 20.0) ** 2) / 320.0)
    )
    # Flatten hills near borders and lake shore
    fx = np.minimum(np.clip((xs - x0) / 8.0, 0.0, 1.0), np.clip((x1 - xs) / 8.0, 0.0, 1.0))
    fz = np.minimum(np.clip((zs - z0) / 8.0, 0.0, 1.0), np.clip((z1 - zs) / 8.0, 0.0, 1.0))
    border_fade = np.minimum(np.minimum(fx, fz), np.clip((lake_shape - 0.78) * 3.0, 0.0, 1.0))
    elev = np.round(hill * border_fade).astype(np.int32)

    for iz in range(z1 - z0 + 1):
        z = z0 + iz
        for ix in range(x1 - x0 + 1):
            x = x0 + ix
            if in_lake[iz, ix]:
                g.set_block(x, -43, z, b_sand)
                g.set_block(x, -42, z, b_water)
                g.set_block(x, -41, z, b_water)
                g.set_block(x, -40, z, b_water)
                if (x + z) % 19 == 0 and (x * 3 + z) % 7 == 0:
                    g.set_block(x, -39, z, b_lily)
            else:
                h_top = SIDEWALK_Y + int(elev[iz, ix])
                for y in range(-40, h_top):
                    g.set_block(x, y, z, b_dirt)
                g.set_block(x, h_top, z, b_grass)
                if near_shore[iz, ix] and (x + z) % 5 == 0:
                    g.set_block(x, h_top, z, "cobblestone")
                elif (x * 13 + z * 29) % 17 == 0:
                    g.set_block(x, h_top + 1, z, b_short)

    # Meandering circular jogging loop around the lake
    for deg in range(0, 360, 2):
        rad = math.radians(deg)
        px = 98.0 + math.cos(rad) * 44.0 + math.sin(rad * 2) * 3.5
        pz = -56.0 + math.sin(rad) * 36.0 + math.cos(rad * 2) * 2.5
        ix, iz = int(round(px)), int(round(pz))
        for ox in range(-2, 3):
            for oz in range(-2, 3):
                if ox * ox + oz * oz <= 5:
                    gx, gz = ix + ox, iz + oz
                    if x0 + 2 <= gx <= x1 - 2 and z0 + 2 <= gz <= z1 - 2:
                        if not in_lake[gz - z0, gx - x0]:
                            # Place on surface
                            for sy in range(SIDEWALK_Y + 4, SIDEWALK_Y - 1, -1):
                                if g.get_block(gx, sy, gz) == b_grass:
                                    g.set_block(gx, sy, gz, b_path if (gx + gz) % 2 == 0 else b_path2)
                                    g.set_block(gx, sy + 1, gz, "air")
                                    break
        if deg % 24 == 0:
            # Warm bollard park lamp beside path
            lx = int(round(px + math.cos(rad) * 3.5))
            lz = int(round(pz + math.sin(rad) * 3.5))
            if x0 + 2 <= lx <= x1 - 2 and z0 + 2 <= lz <= z1 - 2:
                g.set_block(lx, SIDEWALK_Y + 1, lz, "stone_brick_wall")
                g.set_block(lx, SIDEWALK_Y + 2, lz, "lantern")

    # Central Lake Dancing Fountain
    for fx, fz in [(96, -56), (86, -52), (108, -60)]:
        g.set_block(fx, -41, fz, b_sea)
        for dy in range(1, 7 if fx == 96 else 5):
            g.set_block(fx, -40 + dy, fz, b_water)

    # Curved Wooden Arched Footbridge across the western narrow waist of the lake (X=72..92, Z=-42)
    for bx in range(72, 95):
        t = (bx - 72) / 22.0
        arch = int(round(2.5 * math.sin(t * math.pi)))
        by = SIDEWALK_Y + arch
        g.fill(bx, by, -44, bx, by, -40, "spruce_planks")
        g.set_block(bx, by + 1, -44, "oak_fence")
        g.set_block(bx, by + 1, -40, "oak_fence")
        g.fill(bx, by + 1, -43, bx, by + 4, -41, "air")
        if bx in (77, 83, 89):
            g.set_block(bx, by + 2, -44, "lantern")
            g.set_block(bx, by + 2, -40, "lantern")

    # ---------------- Iconic White Tensioned-Membrane Sail Pavilion (白帆篷房) ----------------
    # Signature white sweeping hyperbolic canopies on the NE lakeside deck around (118, -74)
    scx, scz = 118, -74
    g.fill(scx - 10, SIDEWALK_Y, scz - 8, scx + 10, SIDEWALK_Y, scz + 8, "spruce_planks")
    g.fill(scx - 9, SIDEWALK_Y + 1, scz - 7, scx + 9, SIDEWALK_Y + 12, scz + 7, "air")
    # 3 dramatic sweeping white tensioned sail peaks
    peaks = [(scx - 5, scz - 2, 11), (scx + 5, scz - 3, 13), (scx, scz + 4, 9)]
    for px_p, pz_p, ph in peaks:
        g.fill(px_p, SIDEWALK_Y + 1, pz_p, px_p, SIDEWALK_Y + ph, pz_p, "iron_block")
        g.set_block(px_p, SIDEWALK_Y + ph - 2, pz_p, "sea_lantern")
    # Sweeping white hyperbolic sail canopy
    for oz in range(-7, 8):
        for ox in range(-9, 10):
            gx, gz = scx + ox, scz + oz
            # Height interpolated smoothly from nearest sail mast
            best_h = 3.2
            for px_p, pz_p, ph in peaks:
                d = math.hypot(gx - px_p, gz - pz_p)
                h_contrib = ph * math.exp(-d * 0.14)
                if h_contrib > best_h:
                    best_h = h_contrib
            if best_h > 3.8:
                y_sail = SIDEWALK_Y + int(round(best_h))
                g.set_block(gx, y_sail, gz, "white_concrete")
                if (ox + oz) % 4 == 0:
                    g.set_block(gx, y_sail - 1, gz, "smooth_quartz_slab[type=top]")

    # ---------------- Preserved Historic Chen Guichun Residence (陈桂春住宅 / 吴昌硕纪念馆) ----------------
    # Authentic old Shanghai Jiangnan courtyard villa tucked in the east side of Central Green (144, -46)
    hx, hz = 144, -46
    hy = SIDEWALK_Y + 1
    g.fill(hx - 10, hy - 1, hz - 12, hx + 10, hy - 1, hz + 12, "stone_bricks")
    g.fill(hx - 9, hy, hz - 11, hx + 9, hy + 10, hz + 11, "air")
    # Outer white-plaster Jiangnan courtyard wall with dark deepslate tile coping
    g.fill_hollow_box(hx - 9, hy, hz - 11, hx + 9, hy + 3, hz + 11, "calcite")
    g.fill_hollow_box(hx - 9, hy + 4, hz - 11, hx + 9, hy + 4, hz + 11, "deepslate_tiles")
    # Open courtyard entrance gate on West side
    g.fill(hx - 9, hy, hz - 1, hx - 9, hy + 2, hz + 1, "air")
    g.set_block(hx - 10, hy + 3, hz - 2, "lantern")
    g.set_block(hx - 10, hy + 3, hz + 2, "lantern")
    # Main traditional 2-story hall inside courtyard
    g.fill_hollow_box(hx - 5, hy, hz - 7, hx + 6, hy + 6, hz + 7, "calcite", floor="oak_planks")
    # Dark wood timber framing & red doors
    for dz in (-7, -3, 3, 7):
        g.fill(hx - 5, hy, hz + dz, hx - 5, hy + 6, hz + dz, "dark_oak_log")
        g.fill(hx + 6, hy, hz + dz, hx + 6, hy + 6, hz + dz, "dark_oak_log")
    g.fill(hx - 5, hy, hz - 1, hx - 5, hy + 3, hz + 1, "mangrove_planks")
    # Classic pitched dark-tile Jiangnan roof + stepped horse-head gable walls (马头墙!)
    for step in range(6):
        g.fill(hx - 6 + step, hy + 7 + step, hz - 8, hx + 7 - step, hy + 7 + step, hz + 8, "deepslate_tiles")
    # Stepped white Matouqiang gables on north and south ends
    for g_z in (hz - 8, hz + 8):
        g.fill(hx - 6, hy + 7, g_z, hx + 7, hy + 8, g_z, "calcite")
        g.fill(hx - 4, hy + 9, g_z, hx + 5, hy + 10, g_z, "calcite")
        g.fill(hx - 2, hy + 11, g_z, hx + 3, hy + 12, g_z, "calcite")
        g.fill(hx - 6, hy + 9, g_z, hx - 5, hy + 9, g_z, "deepslate_tiles")
        g.fill(hx + 6, hy + 9, g_z, hx + 7, hy + 9, g_z, "deepslate_tiles")
    # Warm courtyard lanterns inside
    g.set_block(hx, hy + 3, hz, "ochre_froglight")

    # ---------------- Lush Park Trees (Willows, Cherry Blossoms, Oaks, Birches) ----------------
    b_oak_log, b_oak_leaf = g.b("oak_log"), g.b("oak_leaves")
    b_birch_log, b_birch_leaf = g.b("birch_log"), g.b("birch_leaves")
    b_cherry_log, b_cherry_leaf = g.b("cherry_log"), g.b("cherry_leaves")
    b_spruce_log, b_spruce_leaf = g.b("spruce_log"), g.b("spruce_leaves")

    # Weeping willows around the lake shore
    willow_spots = [
        (68, -62), (76, -78), (94, -84), (112, -84), (132, -62),
        (124, -36), (104, -26), (78, -32), (66, -46),
    ]
    for wx, wz in willow_spots:
        if not in_lake[wz - z0, wx - x0]:
            _plant_tree(g, wx, SIDEWALK_Y + 1, wz, b_oak_log, b_oak_leaf, height=6, radius=3, willow=True)

    # Cherry blossom grove & lush mixed park trees around outer lawn
    rng = np.random.default_rng(202405)
    for _ in range(55):
        tx = int(rng.integers(x0 + 5, x1 - 5))
        tz = int(rng.integers(z0 + 5, z1 - 5))
        if in_lake[tz - z0, tx - x0]:
            continue
        # Avoid pavilion & heritage villa
        if abs(tx - scx) < 13 and abs(tz - scz) < 11:
            continue
        if abs(tx - hx) < 13 and abs(tz - hz) < 15:
            continue
        # Only plant on grass
        top_y = None
        for sy in range(SIDEWALK_Y + 4, SIDEWALK_Y - 1, -1):
            if g.get_block(tx, sy, tz) == b_grass:
                top_y = sy
                break
        if top_y is None:
            continue
        kind = int(rng.integers(0, 4))
        if kind == 0:
            _plant_tree(g, tx, top_y + 1, tz, b_cherry_log, b_cherry_leaf, height=5, radius=2)
        elif kind == 1:
            _plant_tree(g, tx, top_y + 1, tz, b_birch_log, b_birch_leaf, height=6, radius=2)
        elif kind == 2:
            _plant_tree(g, tx, top_y + 1, tz, b_spruce_log, b_spruce_leaf, height=7, radius=2)
        else:
            _plant_tree(g, tx, top_y + 1, tz, b_oak_log, b_oak_leaf, height=6, radius=3)

    # Colorful flowerbeds near park entrances
    flowers = [g.b("red_tulip"), g.b("pink_tulip"), g.b("white_tulip"), g.b("cornflower"), g.b("dandelion")]
    for bx, bz in [(46, -24), (54, -92), (100, -104), (146, -92), (112, -8), (56, -8)]:
        for oz in range(-3, 4):
            for ox in range(-4, 5):
                if ox * ox + oz * oz <= 14:
                    gx, gz = bx + ox, bz + oz
                    if g.get_block(gx, SIDEWALK_Y, gz) == b_grass:
                        g.set_block(gx, SIDEWALK_Y + 1, gz, flowers[(gx + gz) % len(flowers)])


def build_lujiazui_metro_station(g: WorldGrid) -> None:
    """
    Build Underground Shanghai Metro Line 2 Lujiazui Station (地铁2号线陆家嘴站)
    at Y = -52..-43 under the Mingzhu Ring / IFC plaza, complete with:
    - Sleek glass-canopy street entrance pavilions + stairs
    - Bright white marble underground concourse + Line 2 Emerald Green ribbon stripe
    - Glass Platform Screen Doors (屏蔽门)
    - Parked 4-car Line 2 White-and-Green Metro Train!
    """
    print("  [Metro] Building underground Shanghai Metro Line 2 Lujiazui Station & train...")
    # Station underground hall centered along Z = 36, X = -22..+38, Y = -51..-44
    x0, x1 = -22, 38
    z0, z1 = 29, 43
    y_floor = -51
    y_ceil = -44

    # Excavate station shell
    g.fill(x0 - 1, y_floor - 1, z0 - 1, x1 + 1, y_ceil + 1, z1 + 1, "polished_andesite")
    g.fill(x0, y_floor + 1, z0, x1, y_ceil, z1, "air")
    g.fill(x0, y_floor, z0, x1, y_floor, z1, "smooth_quartz")
    g.fill(x0, y_ceil, z0, x1, y_ceil, z1, "white_concrete")

    # Illuminated ceiling light strips
    for x in range(x0 + 2, x1 - 1, 4):
        g.fill(x, y_ceil, z0 + 2, x, y_ceil, z1 - 2, "sea_lantern")

    # Line 2 Signature Emerald Green Ribbon Stripe along walls!
    g.fill(x0, y_floor + 3, z0 - 1, x1, y_floor + 3, z0 - 1, "lime_concrete")
    g.fill(x0, y_floor + 3, z1 + 1, x1, y_floor + 3, z1 + 1, "lime_concrete")

    # Center island platform (z = 34..38) + two recessed tracks (z = 30..32 and z = 40..42)
    g.fill(x0, y_floor - 1, 30, x1, y_floor, 32, "deepslate_tiles")
    g.fill(x0, y_floor, 30, x1, y_floor, 32, "air")
    g.fill(x0, y_floor - 1, 40, x1, y_floor, 42, "deepslate_tiles")
    g.fill(x0, y_floor, 40, x1, y_floor, 42, "air")
    # Rails
    for z_rail in (30, 32, 40, 42):
        g.fill(x0, y_floor, z_rail, x1, y_floor, z_rail, "iron_bars")
    # Yellow platform safety line + glass platform screen doors (屏蔽门)
    g.fill(x0 + 1, y_floor, 34, x1 - 1, y_floor, 34, "yellow_concrete")
    g.fill(x0 + 1, y_floor, 38, x1 - 1, y_floor, 38, "yellow_concrete")
    for x in range(x0 + 2, x1 - 1):
        if x % 6 not in (2, 3):  # open boarding doors aligned with train doors!
            g.fill(x, y_floor + 1, 33, x, y_floor + 3, 33, "light_blue_stained_glass")
            g.fill(x, y_floor + 1, 39, x, y_floor + 3, 39, "light_blue_stained_glass")
        g.set_block(x, y_floor + 4, 33, "lime_concrete")
        g.set_block(x, y_floor + 4, 39, "lime_concrete")

    # Platform columns
    for x in range(x0 + 5, x1 - 3, 10):
        g.fill(x, y_floor + 1, 36, x, y_ceil - 1, 36, "quartz_pillar")
        g.set_block(x, y_floor + 3, 36, "emerald_block")

    # Parked 4-car Shanghai Metro Line 2 Train on South Track (z = 40..42, x = -18..+34)
    for car in range(4):
        cx0 = -17 + car * 13
        cx1 = cx0 + 11
        g.fill(cx0, y_floor + 1, 40, cx1, y_floor + 4, 42, "white_concrete")
        g.fill(cx0 + 1, y_floor + 1, 41, cx1 - 1, y_floor + 3, 41, "air")
        # Line 2 green livery waist stripe
        g.fill(cx0, y_floor + 2, 40, cx1, y_floor + 2, 40, "lime_concrete")
        g.fill(cx0, y_floor + 2, 42, cx1, y_floor + 2, 42, "lime_concrete")
        # Train windows & interior lights
        for wx in range(cx0 + 2, cx1 - 1, 2):
            g.set_block(wx, y_floor + 3, 40, "cyan_stained_glass")
            g.set_block(wx, y_floor + 3, 42, "cyan_stained_glass")
            g.set_block(wx, y_floor + 4, 41, "sea_lantern")
    # Train front headlights & dark windshield
    g.fill(34, y_floor + 2, 40, 34, y_floor + 3, 42, "black_stained_glass")
    g.set_block(34, y_floor + 1, 40, "ochre_froglight")
    g.set_block(34, y_floor + 1, 42, "ochre_froglight")

    # Street-Level Glass Entrance Pavilion & Staircase at (X = 16..28, Z = 34..38)
    # Stairs going smoothly from surface Y=-39 down to station platform Y=-51
    for step in range(13):
        sx = 15 + step
        sy = SIDEWALK_Y - step
        g.fill(sx, sy + 1, 35, sx, sy + 5, 37, "air")
        g.fill(sx, sy, 35, sx, sy, 37, "smooth_quartz_stairs[facing=west]")
        g.fill(sx, sy, 34, sx, sy + 3, 34, "polished_andesite")
        g.fill(sx, sy, 38, sx, sy + 3, 38, "polished_andesite")
    # Sleek curved glass metro exit canopy on surface (Exit 6 — Lujiazui IFC / Mingzhu Ring)
    g.fill(13, SIDEWALK_Y, 33, 27, SIDEWALK_Y, 39, "polished_andesite")
    g.fill(14, SIDEWALK_Y + 1, 34, 26, SIDEWALK_Y + 4, 38, "air")
    g.fill(14, SIDEWALK_Y + 1, 34, 26, SIDEWALK_Y + 3, 34, "light_blue_stained_glass")
    g.fill(14, SIDEWALK_Y + 1, 38, 26, SIDEWALK_Y + 3, 38, "light_blue_stained_glass")
    g.fill(26, SIDEWALK_Y + 1, 34, 26, SIDEWALK_Y + 3, 38, "light_blue_stained_glass")
    g.fill(14, SIDEWALK_Y + 4, 34, 26, SIDEWALK_Y + 4, 38, "white_concrete")
    # Glowing Line 2 green entrance header sign
    g.fill(14, SIDEWALK_Y + 4, 34, 14, SIDEWALK_Y + 4, 38, "lime_concrete")
    g.set_block(14, SIDEWALK_Y + 3, 36, "sea_lantern")


def build_urban_pocket_parks_and_greenery(g: WorldGrid) -> None:
    """
    Enrich all Lujiazui streetscapes, open plazas, and tower podium surroundings with
    pocket parks, reflecting pools, tree-lined avenues, benches, modern urban sculptures,
    and Bund promenade planters so every street block feels alive at pedestrian scale!
    """
    print("  [Streetscape] Adding pocket parks, boulevard trees, plazas & Bund greenery...")
    b_lg = g.b("light_gray_concrete")
    b_and = g.b("polished_andesite")
    b_grass = g.b("grass_block")
    b_air = g.b("air")
    b_oak_l, b_oak_f = g.b("oak_log"), g.b("oak_leaves")
    b_ch_l, b_ch_f = g.b("cherry_log"), g.b("cherry_leaves")
    b_bir_l, b_bir_f = g.b("birch_log"), g.b("birch_leaves")
    flowers = [g.b("red_tulip"), g.b("pink_tulip"), g.b("white_tulip"), g.b("dandelion"), g.b("cornflower")]

    # 1. Bund promenade lush planters & trees along West Bank (X = -274)
    for z in range(-160, 245, 16):
        if -40 <= z <= -20:
            continue
        g.fill(-276, -38, z - 2, -274, -38, z + 2, b_grass)
        g.set_block(-275, -37, z - 1, flowers[abs(z) % len(flowers)])
        g.set_block(-275, -37, z + 1, flowers[abs(z + 2) % len(flowers)])
        _plant_tree(g, -275, -37, z, b_oak_l, b_oak_f, height=5, radius=2)

    # 2. Pocket Parks & Sculptural Plazas filling open urban blocks cleanly!
    pocket_parks = [
        # (x0, z0, x1, z1, has_fountain, cherry_accent)
        (-112, 224, -56, 256, True, True),   # South-West Riverside Garden south of Citigroup
        (-30, 212, 22, 256, True, False),    # South-Central Sculpture Plaza SW of Shanghai Tower
        (250, 108, 294, 146, True, True),    # East Century Ave Plaza east of SWFC
        (250, 166, 294, 180, False, True),   # East Huayuanshiqiao Linear Greenbelt
        (178, 168, 228, 208, True, False),   # Garden Plaza between SWFC & Ping An
        (-110, 168, -56, 178, False, True),  # Linear Cherry Park north of Citigroup
        (86, 168, 92, 248, False, False),    # Tree-lined plaza edge west of Shanghai Tower
        (10, -184, 40, -138, True, True),    # North Lujiazui Waterfront Pocket Park
        (80, -184, 110, -138, False, True),  # Park between Merchants & Bank of Shanghai
        (182, -184, 226, -138, True, False), # North-East Financial Garden
        (250, -118, 294, -92, False, True),  # East CBD Green Pocket
        (250, -34, 294, 16, True, False),    # East CBD Central Plaza
        (250, 224, 294, 256, False, True),   # SE Corner Park
        (86, 232, 152, 256, True, True),     # South Garden Plaza right below Shanghai Tower!
    ]

    for idx, (x0, z0, x1, z1, has_fnt, cherry) in enumerate(pocket_parks):
        # Check cleanly so we only modify open urban pavement (never overwriting buildings/roads)
        for z in range(z0, z1 + 1):
            for x in range(x0, x1 + 1):
                cur = g.get_block(x, SIDEWALK_Y, z)
                above = g.get_block(x, SIDEWALK_Y + 1, z)
                if cur in (b_lg, b_and) and above == b_air:
                    is_border = (x in (x0, x1)) or (z in (z0, z1))
                    if is_border:
                        g.set_block(x, SIDEWALK_Y, z, "smooth_quartz")
                    else:
                        g.set_block(x, SIDEWALK_Y, z, b_grass)
                        if (x * 7 + z * 13) % 11 == 0:
                            g.set_block(x, SIDEWALK_Y + 1, z, flowers[(x + z) % len(flowers)])
        cx = (x0 + x1) // 2
        cz = (z0 + z1) // 2
        w, d = x1 - x0, z1 - z0
        if has_fnt and w >= 20 and d >= 18:
            # Modern illuminated reflecting pool & marble sculpture in pocket park center
            g.fill(cx - 5, SIDEWALK_Y, cz - 4, cx + 5, SIDEWALK_Y, cz + 4, "smooth_quartz")
            g.fill(cx - 4, SIDEWALK_Y, cz - 3, cx + 4, SIDEWALK_Y, cz + 3, "water")
            g.fill(cx - 3, SIDEWALK_Y - 1, cz - 2, cx + 3, SIDEWALK_Y - 1, cz + 2, "sea_lantern")
            g.fill(cx, SIDEWALK_Y + 1, cz, cx, SIDEWALK_Y + 4, cz, "gold_block" if idx % 2 == 0 else "quartz_pillar")
            g.set_block(cx, SIDEWALK_Y + 5, cz, "ochre_froglight")
        # Plant manicured corner/perimeter trees & warm garden lamps inside the pocket park
        for tx in range(x0 + 4, x1 - 3, 12):
            for tz in range(z0 + 4, z1 - 3, 12):
                if has_fnt and abs(tx - cx) <= 7 and abs(tz - cz) <= 6:
                    continue
                if g.get_block(tx, SIDEWALK_Y, tz) == b_grass and g.get_block(tx, SIDEWALK_Y + 2, tz) == b_air:
                    if cherry and (tx + tz) % 2 == 0:
                        _plant_tree(g, tx, SIDEWALK_Y + 1, tz, b_ch_l, b_ch_f, height=5, radius=2)
                    elif (tx + tz) % 3 == 0:
                        _plant_tree(g, tx, SIDEWALK_Y + 1, tz, b_bir_l, b_bir_f, height=6, radius=2)
                    else:
                        _plant_tree(g, tx, SIDEWALK_Y + 1, tz, b_oak_l, b_oak_f, height=5, radius=2)
        # Corner warm lantern bollards
        for lx, lz in [(x0 + 1, z0 + 1), (x1 - 1, z0 + 1), (x0 + 1, z1 - 1), (x1 - 1, z1 - 1)]:
            if g.get_block(lx, SIDEWALK_Y + 1, lz) == b_air:
                g.set_block(lx, SIDEWALK_Y + 1, lz, "stone_brick_wall")
                g.set_block(lx, SIDEWALK_Y + 2, lz, "lantern")

    # 3. East & South Lush Green Buffer Parkway framing Lujiazui cleanly into surrounding flat grass
    for x in range(-120, 304, 12):
        if g.get_block(x, SIDEWALK_Y, 282) in (b_lg, b_and) and g.get_block(x, SIDEWALK_Y + 2, 282) == b_air:
            g.fill(x - 1, SIDEWALK_Y, 281, x + 1, SIDEWALK_Y, 283, b_grass)
            _plant_tree(g, x, SIDEWALK_Y + 1, 282, b_oak_l, b_oak_f, height=6, radius=2)
    for z in range(-190, 280, 14):
        if g.get_block(296, SIDEWALK_Y, z) in (b_lg, b_and) and g.get_block(296, SIDEWALK_Y + 2, z) == b_air:
            g.fill(295, SIDEWALK_Y, z - 1, 297, SIDEWALK_Y, z + 1, b_grass)
            _plant_tree(g, 296, SIDEWALK_Y + 1, z, b_oak_l, b_oak_f, height=6, radius=2)

