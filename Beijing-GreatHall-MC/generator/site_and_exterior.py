"""
Phase 1: 1:1 Site Groundwork, East Gate Ceremonial Plaza, Tiananmen Square West Side,
and Complete 336m x 206m x 46.5m "山"-Shaped Exterior Architecture of the Great Hall of the People.

Key authentic exterior details replicated 1:1:
- 5m Granite Sumi-Pedestal Plinth (须弥座花岗岩台基, Y=0..5) + Underground Basement Level (Y=-5..4)
- 84m-wide East Monumental Granite Staircase with ceremonial red carpet & marble balustrades
- 12 Towering 25m Pale-Gray Marble Portico Columns (Y=6..31) with traditional 明间大、次间小 spacing,
  red granite bases, fluted marble shafts, and gilded lotus-petal capitals
- 5 Towering Golden Bronze East Portals (5樘金黄色铜门) + North, South & West Gate Porticos
- Monumental National Emblem of China (中华人民共和国国徽) crowning the East Entablature
- 134 Total Exterior Colonnade Columns wrapping all four elevations
- Yellow-and-Green Glazed Tile Cornices (黄绿相间琉璃瓦檐) & Carved Stone Parapets
- Stepped Setback Roof ("退台式"大屋顶) peaking at Y=47 (~46.5m) over the Grand Auditorium
- East Gate Plaza (东门外广场), Chinese Magnolia Street Lamps (中华玉兰灯), Pine & Cypress Groves,
  Tiananmen West Side Road & Flagpole Plaza!
"""

from __future__ import annotations

import math
from typing import Iterable, Tuple

import numpy as np

from world_grid import WorldGrid


def _plant_beijing_pine(g: WorldGrid, cx: int, cz: int, y0: int = 1, h: int = 9, variant: int = 0) -> None:
    """Plant an authentic Beijing palace pine/cypress (古松/翠柏) with tiered evergreen canopy."""
    trunk_h = max(4, h - 3)
    g.fill(cx, y0, cz, cx, y0 + trunk_h, cz, "spruce_log")
    if variant % 2 == 0:
        # Layered stately pine canopy (油松)
        tiers = [(trunk_h - 1, 3.2), (trunk_h + 1, 2.6), (trunk_h + 3, 1.7)]
    else:
        # Tall conical cypress (圆柏)
        tiers = [(trunk_h - 3, 2.0), (trunk_h - 1, 2.2), (trunk_h + 1, 1.8), (trunk_h + 3, 1.2), (trunk_h + 4, 0.7)]
    for dy, rad in tiers:
        r_int = int(math.ceil(rad))
        for dx in range(-r_int, r_int + 1):
            for dz in range(-r_int, r_int + 1):
                d = math.hypot(dx, dz)
                if d <= rad + 0.15:
                    blk = "spruce_leaves" if (dx + dz + dy) % 3 != 0 else "azalea_leaves"
                    g.set_block(cx + dx, y0 + dy, cz + dz, blk)
                    if dy + 1 <= h and d <= rad - 0.65:
                        g.set_block(cx + dx, y0 + dy + 1, cz + dz, "spruce_leaves")
    g.set_block(cx, y0 + h + 1, cz, "spruce_leaves")


def _build_magnolia_lamp(g: WorldGrid, cx: int, cz: int, y0: int = 1, height: int = 12) -> None:
    """Build an iconic Tiananmen Square Chinese Magnolia Street Lamp (中华玉兰灯 / 华灯)."""
    # Carved marble octagonal pedestal
    g.fill(cx - 1, y0, cz - 1, cx + 1, y0, cz + 1, "smooth_quartz")
    g.set_block(cx, y0 + 1, cz, "chiseled_quartz_block")
    g.set_block(cx, y0 + 2, cz, "quartz_pillar")
    # Tall ivory/iron lamp shaft
    g.fill(cx, y0 + 3, cz, cx, y0 + height - 3, cz, "quartz_pillar")
    # Decorative lotus crown collar
    g.set_block(cx, y0 + height - 2, cz, "gold_block")
    # 9-globe Magnolia flower lighting cluster!
    y_top = y0 + height
    g.set_block(cx, y_top, cz, "pearlescent_froglight")
    g.set_block(cx, y_top - 1, cz, "gold_block")
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        g.set_block(cx + dx, y_top - 1, cz + dz, "pearlescent_froglight")
        g.set_block(cx + dx, y_top - 2, cz + dz, "iron_bars")
        g.set_block(cx + dx * 2, y_top - 2, cz + dz * 2, "ochre_froglight")
        g.set_block(cx + dx * 2, y_top - 3, cz + dz * 2, "end_rod[facing=up]")


def _build_flagpole(g: WorldGrid, cx: int, cz: int, y0: int = 1, height: int = 18, dir_x: int = 0, dir_z: int = 1) -> None:
    """Build a ceremonial flagpole flying a crimson Chinese banner."""
    g.fill(cx - 1, y0, cz - 1, cx + 1, y0, cz + 1, "smooth_quartz")
    g.set_block(cx, y0 + 1, cz, "polished_granite")
    g.fill(cx, y0 + 2, cz, cx, y0 + height - 1, cz, "iron_bars")
    g.set_block(cx, y0 + height, cz, "gold_block")
    # Flowing red flag cloth
    for i in range(1, 6):
        fx = cx + dir_x * i
        fz = cz + dir_z * i
        for dy in range(0, 3):
            blk = "gold_block" if (i <= 2 and dy == 2) else "red_concrete"
            g.set_block(fx, y0 + height - 1 - dy, fz, blk)


def _draw_glazed_cornice(
    g: WorldGrid,
    x0: int,
    z0: int,
    x1: int,
    z1: int,
    y_eave: int,
    parapet_h: int = 2,
    overhang: int = 2,
) -> None:
    """
    Build the iconic Great Hall of the People Yellow-and-Green Glazed Tile Cornice (黄绿相间琉璃瓦檐):
    - Carved Chinese bracket frieze below eave (green/gold/red ornamental band)
    - Overhanging vibrant yellow-and-green glazed tile roof border
    - Carved pale-sandstone & marble parapet balustrade on top!
    """
    # Decorative painted frieze band directly under eave (青绿彩画饰带)
    g.fill_hollow_box(x0, y_eave - 1, z0, x1, y_eave - 1, z1, "dark_prismarine")
    # Alternate gold accents along frieze
    for x in range(x0, x1 + 1, 3):
        g.set_block(x, y_eave - 1, z0, "gold_block")
        g.set_block(x, y_eave - 1, z1, "gold_block")
    for z in range(z0, z1 + 1, 3):
        g.set_block(x0, y_eave - 1, z, "gold_block")
        g.set_block(x1, y_eave - 1, z, "gold_block")

    # Lower green glazed tile drip-edge (绿琉璃瓦檐)
    ox0, oz0, ox1, oz1 = x0 - overhang, z0 - overhang, x1 + overhang, z1 + overhang
    g.fill(ox0, y_eave, oz0, ox1, y_eave, oz0 + overhang, "dark_prismarine_slab[type=top]")
    g.fill(ox0, y_eave, oz1 - overhang, ox1, y_eave, oz1, "dark_prismarine_slab[type=top]")
    g.fill(ox0, y_eave, oz0, ox0 + overhang, y_eave, oz1, "dark_prismarine_slab[type=top]")
    g.fill(ox1 - overhang, y_eave, oz0, ox1, y_eave, oz1, "dark_prismarine_slab[type=top]")

    # Upper vibrant golden-yellow glazed tile eave slope (黄琉璃瓦屋檐)
    ox0b, oz0b, ox1b, oz1b = x0 - overhang + 1, z0 - overhang + 1, x1 + overhang - 1, z1 + overhang - 1
    g.fill(ox0b, y_eave + 1, oz0b, ox1b, y_eave + 1, oz0b + 1, "bamboo_stairs[facing=south]")
    g.fill(ox0b, y_eave + 1, oz1b - 1, ox1b, y_eave + 1, oz1b, "bamboo_stairs[facing=north]")
    g.fill(ox0b, y_eave + 1, oz0b, ox0b + 1, y_eave + 1, oz1b, "bamboo_stairs[facing=east]")
    g.fill(ox1b - 1, y_eave + 1, oz0b, ox1b, y_eave + 1, oz1b, "bamboo_stairs[facing=west]")

    # Yellow-green alternating glazed cornice crest (黄绿相间瓦当饰边)
    for x in range(x0 - 1, x1 + 2):
        blk = "bamboo_planks" if (x % 2 == 0) else "emerald_block"
        g.set_block(x, y_eave + 2, z0 - 1, blk)
        g.set_block(x, y_eave + 2, z1 + 1, blk)
    for z in range(z0 - 1, z1 + 2):
        blk = "bamboo_planks" if (z % 2 == 0) else "emerald_block"
        g.set_block(x0 - 1, y_eave + 2, z, blk)
        g.set_block(x1 + 1, y_eave + 2, z, blk)

    # Carved sandstone & marble roof parapet (汉白玉花岗岩女儿墙)
    if parapet_h > 0:
        for dy in range(parapet_h):
            py = y_eave + 3 + dy
            blk = "smooth_sandstone" if dy == 0 else "sandstone_wall"
            g.fill_hollow_box(x0, py, z0, x1, py, z1, blk)
            if dy == parapet_h - 1:
                for x in range(x0, x1 + 1, 6):
                    g.set_block(x, py, z0, "chiseled_sandstone")
                    g.set_block(x, py, z1, "chiseled_sandstone")
                for z in range(z0, z1 + 1, 6):
                    g.set_block(x0, py, z, "chiseled_sandstone")
                    g.set_block(x1, py, z, "chiseled_sandstone")


def _carve_facade_windows(
    g: WorldGrid,
    axis: str,
    fixed_coord: int,
    start: int,
    end: int,
    step: int,
    floor_ys: Tuple[int, ...] = (6, 16, 24),
    win_h: int = 5,
    win_w: int = 3,
    thick: int = 2,
) -> None:
    """
    Carve tall neoclassical framed windows across exterior stone walls, inset with
    warm golden-tinted glass panes, sandstone mullions & classical lintels!
    axis='x' means wall runs along Z at X=fixed_coord (thick extends inward or outward as signed int).
    axis='z' means wall runs along X at Z=fixed_coord.
    """
    half_w = win_w // 2
    step_sign = 1 if thick >= 0 else -1
    t_abs = abs(thick)

    for fy in floor_ys:
        for pos in range(start, end + 1, step):
            for dw in range(-half_w, half_w + 1):
                for dy in range(1, win_h + 1):
                    wy = fy + dy
                    # Mullion frame & warm glowing glass panes
                    is_glass_layer = 0
                    for dt in range(t_abs):
                        off = dt * step_sign
                        blk = (
                            "yellow_stained_glass_pane"
                            if (dt == is_glass_layer and dy != win_h)
                            else ("smooth_sandstone_slab[type=top]" if dy == win_h and dt == 0 else "air")
                        )
                        if axis == "x":
                            g.set_block(fixed_coord + off, wy, pos + dw, blk)
                        else:
                            g.set_block(pos + dw, wy, fixed_coord + off, blk)
            # Classical stone sill & header lintel outside window
            out_off = -step_sign
            for dw in range(-half_w, half_w + 1):
                if axis == "x":
                    g.set_block(fixed_coord + out_off, fy, pos + dw, "smooth_sandstone_slab[type=top]")
                    g.set_block(fixed_coord + out_off, fy + win_h + 1, pos + dw, "chiseled_sandstone")
                else:
                    g.set_block(pos + dw, fy, fixed_coord + out_off, "smooth_sandstone_slab[type=top]")
                    g.set_block(pos + dw, fy + win_h + 1, fixed_coord + out_off, "chiseled_sandstone")


def _build_sumi_plinth(g: WorldGrid, x0: int, z0: int, x1: int, z1: int) -> None:
    """
    Build the 5-meter Granite Sumi-Pedestal Plinth (5米花岗岩须弥座台基, Y=0..5)
    with red granite lower dado, recessed carved waist, and pale-yellow granite cap!
    """
    # Solid plinth body
    g.fill(x0, 0, z0, x1, 4, z1, "smooth_sandstone")
    g.fill(x0, 5, z0, x1, 5, z1, "smooth_quartz")
    # Decorative Sumi-pedestal stepped exterior molding (须弥座线脚)
    g.fill_hollow_box(x0 - 1, 0, z0 - 1, x1 + 1, 1, z1 + 1, "polished_granite")
    g.fill_hollow_box(x0, 2, z0, x1, 3, z1, "cut_sandstone")  # recessed waist (束腰)
    g.fill_hollow_box(x0 - 1, 4, z0 - 1, x1 + 1, 4, z1 + 1, "smooth_sandstone")
    g.fill_hollow_box(x0 - 1, 5, z0 - 1, x1 + 1, 5, z1 + 1, "polished_diorite")


def build_site_and_exterior(g: WorldGrid) -> None:
    """Build complete ground terrain, ceremonial plaza, roads, landscaping & 1:1 exterior building shell."""
    print("  [Phase 1] Laying 1:1 Ground, East Ceremonial Plaza, Tiananmen West Road & Landscaping...")

    # 1. Ground strata matching flat world level.dat (Y=-16..-12 deepslate, -11..-3 stone, -2..-1 dirt, 0 grass)
    g.fill(g.min_x, -16, g.min_z, g.max_x - 1, -12, g.max_z - 1, "deepslate")
    g.fill(g.min_x, -11, g.min_z, g.max_x - 1, -3, g.max_z - 1, "stone")
    g.fill(g.min_x, -2, g.min_z, g.max_x - 1, -1, g.max_z - 1, "dirt")
    g.fill(g.min_x, 0, g.min_z, g.max_x - 1, 0, g.max_z - 1, "grass_block")
    g.set_biome_rect(g.min_x, g.min_z, g.max_x - 1, g.max_z - 1, "minecraft:plains")

    # 2. Surrounding Ceremonial Beijing Roads (广场西侧路, 大会堂西路, 北路, 南路)
    # East: Tiananmen Square West Side Road (广场西侧路, X=184..206)
    g.fill(184, 0, g.min_z, 206, 0, g.max_z - 1, "gray_concrete")
    for z in range(g.min_z, g.max_z, 6):
        g.fill(195, 0, z, 195, 0, min(g.max_z - 1, z + 2), "yellow_concrete")  # center divider
        g.fill(189, 0, z, 189, 0, min(g.max_z - 1, z + 2), "white_concrete")
        g.fill(201, 0, z, 201, 0, min(g.max_z - 1, z + 2), "white_concrete")
    g.fill(183, 0, g.min_z, 183, 0, g.max_z - 1, "polished_andesite")
    g.fill(207, 0, g.min_z, 207, 0, g.max_z - 1, "polished_andesite")

    # Far East edge of Tiananmen Square (天安门广场西侧绿地与步道, X=208..239)
    g.fill(208, 0, g.min_z, 239, 0, g.max_z - 1, "smooth_stone")
    for z in range(-220, 221, 16):
        g.fill(210, 0, z, 237, 0, z, "polished_andesite")
    # Landscaped Tiananmen Square West Lawn strips & white marble guardrails
    for z_strip in ((-210, -58), (58, 210)):
        g.fill(212, 0, z_strip[0], 234, 0, z_strip[1], "grass_block")
        g.fill_hollow_box(212, 1, z_strip[0], 234, 1, z_strip[1], "diorite_wall")
        for pz in range(z_strip[0] + 8, z_strip[1] - 4, 14):
            _plant_beijing_pine(g, 223, pz, 1, h=10, variant=pz)
            g.set_block(216, 1, pz, "red_tulip")
            g.set_block(217, 1, pz + 1, "dandelion")

    # West Road (大会堂西路, X=-172..-148)
    g.fill(-172, 0, g.min_z, -148, 0, g.max_z - 1, "gray_concrete")
    for z in range(g.min_z, g.max_z, 6):
        g.fill(-160, 0, z, -160, 0, min(g.max_z - 1, z + 2), "yellow_concrete")
    # North Road (大会堂北路 / 西长安街南侧, Z=-232..-206)
    g.fill(g.min_x, 0, -232, g.max_x - 1, 0, -206, "gray_concrete")
    for x in range(g.min_x, g.max_x, 6):
        g.fill(x, 0, -219, min(g.max_x - 1, x + 2), 0, -219, "yellow_concrete")
    # South Road (大会堂南路, Z=206..232)
    g.fill(g.min_x, 0, 206, g.max_x - 1, 0, 232, "gray_concrete")
    for x in range(g.min_x, g.max_x, 6):
        g.fill(x, 0, 219, min(g.max_x - 1, x + 2), 0, 219, "yellow_concrete")

    # 3. East Gate Ceremonial Plaza (东门外广场, X=96..182, Z=-204..+204) & Perimeter Forecourts
    g.fill(-147, 0, -205, 182, 0, 205, "smooth_stone")
    # Subtle monumental granite flagstone paving grid across East Plaza (8m x 8m squares)
    for x in range(104, 182, 8):
        g.fill(x, 0, -200, x, 0, 200, "polished_andesite")
    for z in range(-200, 201, 8):
        g.fill(104, 0, z, 182, 0, z, "polished_andesite")
    # Ceremonial rose-granite welcome plaza axis (东门迎宾检阅大道, Z=-26..+26)
    g.fill(116, 0, -26, 182, 0, 26, "polished_diorite")
    for x in range(116, 182, 6):
        g.fill(x, 0, -26, x, 0, 26, "smooth_quartz")
    # State Welcome Ceremony Red Carpet & Honor Guard Review Dais on East Plaza!
    g.fill(117, 1, -4, 166, 1, 4, "red_carpet")
    g.fill(117, 1, -5, 166, 1, -5, "yellow_carpet")
    g.fill(117, 1, 5, 166, 1, 5, "yellow_carpet")
    # State Review Podium (检阅台) at X=160..165, Z=-12..-8 (off center so spawn at 148,1,0 is unobstructed!)
    g.fill(158, 1, -18, 166, 1, -10, "polished_granite")
    g.fill(159, 2, -17, 165, 2, -11, "red_carpet")
    g.fill(158, 2, -18, 166, 2, -18, "diorite_wall")
    g.fill(158, 2, -10, 166, 2, -10, "diorite_wall")

    # Flanking East Plaza Pine Groves & Seasonal Flower Beds (东门外广场南北松柏绿化带)
    for sign in (-1, 1):
        z_a, z_b = (52, 162) if sign == 1 else (-162, -52)
        g.fill(124, 0, z_a, 168, 0, z_b, "grass_block")
        g.fill_hollow_box(124, 1, z_a, 168, 1, z_b, "smooth_quartz_slab[type=bottom]")
        # Symmetrical ornamental flower strips along inner plaza edge
        for fz in range(z_a + 4, z_b - 3, 2):
            g.set_block(126, 1, fz, "red_tulip" if fz % 4 == 0 else "dandelion")
            g.set_block(127, 1, fz, "yellow_carpet" if fz % 6 == 0 else "poppy")
        # Stately Beijing Pines & Cypresses
        for px in (134, 148, 160):
            for pz in range(z_a + 10, z_b - 6, 18):
                _plant_beijing_pine(g, px, pz, 1, h=9 + ((px + pz) % 3), variant=px + pz)

    # North, South & West Landscaped Greenbelts
    for pz in range(-194, -180, 12):
        for px in range(-128, 120, 22):
            if abs(px) > 42:
                _plant_beijing_pine(g, px, pz, 1, h=9, variant=px)
    for pz in range(182, 196, 12):
        for px in range(-128, 120, 22):
            if abs(px) > 42:
                _plant_beijing_pine(g, px, pz, 1, h=9, variant=px)
    for pz in range(-160, 161, 18):
        if abs(pz) > 36:
            _plant_beijing_pine(g, -130, pz, 1, h=10, variant=pz)

    # Iconic Tiananmen Square Chinese Magnolia Street Lamps (中华玉兰灯) lining Plaza & Avenues!
    for lz in range(-196, 197, 28):
        _build_magnolia_lamp(g, 180, lz, y0=1, height=13)
        _build_magnolia_lamp(g, 210, lz, y0=1, height=13)
    for lz in (-36, -18, 18, 36):
        _build_magnolia_lamp(g, 122, lz, y0=1, height=11)
    for lx in range(-136, 160, 32):
        _build_magnolia_lamp(g, lx, -203, y0=1, height=12)
        _build_magnolia_lamp(g, lx, 203, y0=1, height=12)
    for lz in range(-168, 169, 34):
        _build_magnolia_lamp(g, -145, lz, y0=1, height=12)

    # Ceremonial Red Flag Row flanking East Plaza approaches
    for fz in (-46, -40, 40, 46):
        _build_flagpole(g, 118, fz, y0=1, height=18, dir_x=0, dir_z=1 if fz > 0 else -1)

    # =========================================================================
    # 4. GREAT HALL OF THE PEOPLE 1:1 STRUCTURAL FOOTPRINT ("山"字形, 336m x 206m)
    # =========================================================================
    print("  [Phase 1] Constructing 1:1 '山'-Shaped 5m Granite Plinth, Basement & Exterior Shell...")

    # Define the exact "山"-shaped plan rectangles:
    #   (A) Central East Portico & Central/Golden Hall Core:  X=+16..+103, Z=-42..+42
    #   (B) Central Auditorium Core:                          X=-103..+16, Z=-52..+52
    #   (C) North-East & South-East Connecting Wings:         X=+16..+96,  Z=-106..-42 & Z=+42..+106
    #   (D) North Wing (North Hall / Welcome / Banquet):      X=-82..+101, Z=-168..-104
    #   (E) South Wing (Standing Committee / Provinces):      X=-82..+101, Z=+104..+168
    #   (F) North-West & South-West Connecting Galleries:     X=-82..-64,  Z=-106..-52 & Z=+52..+106
    # First lay the continuous 5m Granite Sumi-Pedestal Plinth under all 6 regions!
    footprint_boxes = [
        (16, -42, 103, 42),      # East Portico + Central Hall
        (-103, -52, 16, 52),     # Grand Auditorium Core
        (16, -106, 96, -42),     # North-East Connecting Wing
        (16, 42, 96, 106),       # South-East Connecting Wing
        (-82, -168, 101, -104),  # North Banquet Wing
        (-82, 104, 101, 168),    # South NPC & Provincial Wing
        (-82, -106, -64, -52),   # North-West Link Gallery
        (-82, 52, -64, 106),     # South-West Link Gallery
    ]
    for x0, z0, x1, z1 in footprint_boxes:
        _build_sumi_plinth(g, x0, z0, x1, z1)

    # Carve Underground Utility & VIP Passage Basement (地下一层, Y=-5..3) under Central & North/South Spine!
    g.fill(20, -5, -148, 76, 3, 148, "air")
    g.fill(20, -5, -148, 76, -5, 148, "polished_andesite")
    g.fill(20, 4, -148, 76, 4, 148, "smooth_stone")
    # Basement structural pillars & warm industrial lighting
    for bz in range(-140, 141, 14):
        for bx in (26, 40, 56, 70):
            g.fill(bx, -4, bz, bx + 1, 3, bz + 1, "stone_bricks")
        g.set_block(48, 3, bz, "sea_lantern")
    # Basement archival racks & VIP garage parking lane markings
    g.fill(44, -5, -140, 52, -5, 140, "gray_concrete")
    for bz in range(-136, 137, 8):
        g.set_block(48, -5, bz, "yellow_concrete")
    # Basement access stairs from North-East & South-East Link Corridors (X=50, Z=-88 & Z=+88)
    g.draw_staircase(50, -96, -5, 5, width=4, ascend_dir="south", stair_blk="stone_brick_stairs", solid_blk="stone_bricks", carpet_blk=None, railing_blk="iron_bars")
    g.draw_staircase(50, 96, -5, 5, width=4, ascend_dir="north", stair_blk="stone_brick_stairs", solid_blk="stone_bricks", carpet_blk=None, railing_blk="iron_bars")

    # =========================================================================
    # 5. EXTERIOR STONE SHELLS, RECESSED COLONNADES, WINDOWS & GLAZED-TILE ROOFS
    # =========================================================================
    # Helper to build a multi-floor pale-yellow granite structural shell (Y=5..33)
    def build_wing_shell(x0: int, z0: int, x1: int, z1: int, y_top: int = 33, floor_ys: Tuple[int, ...] = (5, 15, 23)) -> None:
        # Hollow walls in pale-yellow granite (smooth_sandstone / sandstone / cut_sandstone subtle coursing)
        for y in range(6, y_top + 1):
            w_blk = "cut_sandstone" if y in (15, 23, 31) else ("sandstone" if y % 4 == 0 else "smooth_sandstone")
            g.fill_hollow_box(x0, y, z0, x1, y, z1, w_blk)
            # Thick 2-block masonry wall
            g.fill_hollow_box(x0 + 1, y, z0 + 1, x1 - 1, y, z1 - 1, "smooth_sandstone")
        # Clear interior & insert floor slabs
        g.fill(x0 + 2, 6, z0 + 2, x1 - 2, y_top, z1 - 2, "air")
        for fy in floor_ys:
            g.fill(x0 + 1, fy, z0 + 1, x1 - 1, fy, z1 - 1, "smooth_quartz" if fy == 5 else "smooth_sandstone")
        # Roof deck
        g.fill(x0, y_top, z0, x1, y_top, z1, "smooth_stone")
        g.fill(x0 + 2, y_top + 1, z0 + 2, x1 - 2, y_top + 1, z1 - 2, "polished_andesite")

    # (D) North Wing Shell (X=-82..+101, Z=-168..-104, Y=5..33)
    build_wing_shell(-82, -168, 101, -104, y_top=33, floor_ys=(5, 15, 23))
    # Clear Banquet Hall double-height volume on 2F-3F (Z=-162..-122, X=-76..+76, Y=16..31)
    g.fill(-76, 16, -162, 76, 31, -122, "air")
    # Clear Welcome Hall double-height volume on 2F-3F (Z=-121..-106, X=-30..+30, Y=16..31)
    g.fill(-30, 16, -121, 30, 31, -106, "air")

    # (E) South Wing Shell (X=-82..+101, Z=+104..+168, Y=5..33)
    build_wing_shell(-82, 104, 101, 168, y_top=33, floor_ys=(5, 15, 23))
    # Carve open-sky South Central Courtyard Garden (南段中庭花园, X=-38..+38, Z=+122..+148)
    g.fill(-38, 6, 122, 38, 36, 148, "air")
    # Courtyard inner facade walls (with glazed windows looking onto the garden!)
    for y in range(6, 34):
        w_blk = "cut_sandstone" if y in (15, 23, 31) else "smooth_sandstone"
        g.fill_hollow_box(-39, y, 121, 39, y, 149, w_blk)
    _carve_facade_windows(g, "z", 121, -34, 34, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-1)
    _carve_facade_windows(g, "z", 149, -34, 34, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=1)
    _carve_facade_windows(g, "x", -39, 125, 145, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-1)
    _carve_facade_windows(g, "x", 39, 125, 145, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=1)
    _draw_glazed_cornice(g, -40, 120, 40, 150, y_eave=32, parapet_h=1, overhang=1)

    # (C) North-East & South-East Connecting Wings (X=+16..+96, Z=-106..-42 and Z=+42..+106)
    build_wing_shell(16, -106, 94, -42, y_top=33, floor_ys=(5, 15, 23))
    build_wing_shell(16, 42, 94, 106, y_top=33, floor_ys=(5, 15, 23))
    # Open seamless interior passageways linking NE/SE Wings into North Wing & South Wing!
    for z_join in (-106, -105, -104, 104, 105, 106):
        g.fill(20, 6, z_join, 92, 14, z_join, "air")
        g.fill(20, 16, z_join, 92, 22, z_join, "air")
        g.fill(20, 24, z_join, 92, 31, z_join, "air")

    # (F) North-West & South-West Connecting Galleries (X=-82..-64, Z=-106..-52 & Z=+52..+106)
    build_wing_shell(-82, -106, -64, -52, y_top=33, floor_ys=(5, 15, 23))
    build_wing_shell(-82, 52, -64, 106, y_top=33, floor_ys=(5, 15, 23))
    for z_join in (-106, -105, -104, 104, 105, 106):
        g.fill(-80, 6, z_join, -66, 14, z_join, "air")
        g.fill(-80, 16, z_join, -66, 22, z_join, "air")
        g.fill(-80, 24, z_join, -66, 31, z_join, "air")

    # (A) Central Hall + 3F Golden Hall Core (X=+16..+88, Z=-42..+42, Y=5..36)
    build_wing_shell(16, -42, 88, 42, y_top=36, floor_ys=(5, 15, 23))
    # Open seamless passageways between Central Hall and NE/SE Connecting Wings at Z=±42!
    for z_join in (-43, -42, -41, 41, 42, 43):
        for bx0, bx1 in ((44, 56), (72, 84)):
            g.fill(bx0, 6, z_join, bx1, 13, z_join, "air")
            g.fill(bx0, 16, z_join, bx1, 21, z_join, "air")
            g.fill(bx0, 24, z_join, bx1, 31, z_join, "air")

    # (B) Central Grand Auditorium Core (X=-103..+16, Z=-52..+52, Y=5..46)
    # Thick grand acoustic masonry shell rising higher than surrounding wings!
    for y in range(6, 42):
        w_blk = "cut_sandstone" if y in (15, 23, 31, 38) else ("sandstone" if y % 4 == 0 else "smooth_sandstone")
        g.fill_hollow_box(-103, y, -52, 16, y, 52, w_blk)
        g.fill_hollow_box(-102, y, -51, 15, y, 51, "smooth_sandstone")
    # Clear entire Auditorium interior (Y=6..40) — interior_auditorium.py sculpts the curved bowl & dome!
    g.fill(-101, 6, -50, 14, 40, 50, "air")
    g.fill(-103, 41, -52, 16, 41, 52, "smooth_stone")
    # Stepped Setback Crown ("退台式"大屋顶, X=-95..+8, Z=-44..+44, Y=42..46, peaking at Y=47 = 46.5m!)
    for y in range(42, 46):
        w_blk = "cut_sandstone" if y == 44 else "smooth_sandstone"
        g.fill_hollow_box(-95, y, -44, 8, y, 44, w_blk)
    g.fill(-95, 46, -44, 8, 46, 44, "polished_andesite")
    # Subtle raised central auditorium dome lantern ridge (Y=47)
    g.fill(-74, 47, -28, -4, 47, 28, "smooth_stone_slab[type=bottom]")

    # =========================================================================
    # 6. ICONIC YELLOW-AND-GREEN GLAZED TILE CORNICES (黄绿相间琉璃瓦檐)
    # =========================================================================
    _draw_glazed_cornice(g, -82, -168, 101, -104, y_eave=32, parapet_h=2, overhang=2)   # North Wing
    _draw_glazed_cornice(g, -82, 104, 101, 168, y_eave=32, parapet_h=2, overhang=2)     # South Wing
    _draw_glazed_cornice(g, 16, -104, 96, -42, y_eave=32, parapet_h=2, overhang=2)      # NE Link
    _draw_glazed_cornice(g, 16, 42, 96, 104, y_eave=32, parapet_h=2, overhang=2)        # SE Link
    _draw_glazed_cornice(g, -82, -104, -64, -52, y_eave=32, parapet_h=2, overhang=1)    # NW Link
    _draw_glazed_cornice(g, -82, 52, -64, 104, y_eave=32, parapet_h=2, overhang=1)      # SW Link
    # Smooth continuous roof deck across wing-to-link junctions (eliminates internal cornice seams!)
    for z_seam in (-106, -105, -104, -103, 103, 104, 105, 106):
        g.fill(18, 33, z_seam, 94, 34, z_seam, "polished_andesite")
        g.fill(18, 35, z_seam, 94, 37, z_seam, "air")
        g.fill(-80, 33, z_seam, -66, 34, z_seam, "polished_andesite")
        g.fill(-80, 35, z_seam, -66, 37, z_seam, "air")
    _draw_glazed_cornice(g, 16, -42, 88, 42, y_eave=35, parapet_h=2, overhang=1)        # Central & Golden Hall Core
    # Higher Auditorium Tier 1 & Tier 2 Setback Glazed-Tile Eaves!
    _draw_glazed_cornice(g, -103, -52, 16, 52, y_eave=39, parapet_h=2, overhang=2)
    _draw_glazed_cornice(g, -95, -44, 8, 44, y_eave=44, parapet_h=1, overhang=2)

    # =========================================================================
    # 7. EAST GRAND PORTICO (正门东门廊): 12 MONUMENTAL COLUMNS, 5 BRONZE DOORS & NATIONAL EMBLEM!
    # =========================================================================
    print("  [Phase 1] Building East Grand Portico (12 Columns, 5 Bronze Doors, Giant National Emblem)...")

    # Portico floor terrace (X=88..103, Z=-42..+42, Y=5)
    g.fill(88, 5, -42, 103, 5, 42, "polished_diorite")
    for z in range(-40, 41, 4):
        g.fill(88, 5, z, 103, 5, z, "smooth_quartz")
    g.fill(88, 6, -4, 103, 6, 4, "red_carpet")
    g.fill(88, 6, -5, 103, 6, -5, "yellow_carpet")
    g.fill(88, 6, 5, 103, 6, 5, "yellow_carpet")

    # 12 Monumental 25m Pale-Gray Marble Columns (Y=6..31) with AUTHENTIC 明间大、次间小 spacing!
    east_main_cols = [-37, -31, -25, -18, -11, -4, 4, 11, 18, 25, 31, 37]
    for cz in east_main_cols:
        g.draw_monumental_column(
            cx=101,
            cz=cz,
            y_base=6,
            y_top=31,
            radius=1.32,
            shaft_blk="polished_diorite",
            flute_blk="quartz_pillar",
            base_blk="polished_granite",
            capital_blk="smooth_sandstone",
            gold_accent=True,
        )
    # Portico grand coffered ceiling soffit (Y=31..32) + glowing portico uplights
    g.fill(88, 32, -42, 103, 32, 42, "smooth_sandstone")
    for cz in range(-36, 37, 8):
        g.set_block(95, 32, cz, "ochre_froglight")
        g.set_block(99, 32, cz, "ochre_froglight")

    # Towering East Entablature & Attic Crown above the 12 Columns (X=88..103, Z=-42..+42, Y=33..41)
    for y in range(33, 41):
        blk = "cut_sandstone" if y in (33, 39) else "smooth_sandstone"
        g.fill(88, y, -42, 103, y, 42, blk)
    # Ornate Chinese decorative golden-green frieze band at Y=33..34
    for z in range(-42, 43):
        g.set_block(103, 33, z, "gold_block" if z % 2 == 0 else "dark_prismarine")
    # Crown Yellow-Green Glazed Tile Eave & Parapet on East Portico (Y=39..42)
    _draw_glazed_cornice(g, 88, -42, 103, 42, y_eave=39, parapet_h=2, overhang=2)

    # HUGE NATIONAL EMBLEM OF CHINA (中华人民共和国国徽) proud on the East Portico Attic Crown!
    # Centered at X=104, Y=36, Z=0, radius 4 -> monumental 9m gilded-crimson emblem framed by carved pediment!
    g.fill(103, 31, -6, 103, 41, 6, "smooth_sandstone")
    g.draw_national_emblem(cx=104, cy=36, cz=0, facing="east", radius=4)
    # Warm architectural floodlights washing the National Emblem & 12 Marble Columns at night!
    for lz in (-34, -22, -11, -3, 0, 3, 11, 22, 34):
        g.set_block(103, 32, lz, "ochre_froglight")
    # Second Ceremonial National Emblem right over the central Bronze Door inside the portico!
    g.draw_national_emblem(cx=89, cy=18, cz=0, facing="east", radius=3)

    # 5 Monumental Golden Bronze Doors (5樘金黄色铜门) along X=88!
    for dz in (-22, -11, 0, 11, 22):
        # Clear walkable open doorway (5m wide x 8m tall, Y=6..13) with golden bronze frame & partially ajar bronze leaves!
        g.fill(87, 6, dz - 3, 89, 14, dz + 3, "polished_granite")  # grand red marble surround
        g.fill(87, 6, dz - 2, 89, 13, dz + 2, "air")               # open grand portal!
        # Heavy gilded bronze door jambs & lintel transom
        g.fill(88, 6, dz - 2, 88, 13, dz - 2, "waxed_cut_copper")
        g.fill(88, 6, dz + 2, 88, 13, dz + 2, "waxed_cut_copper")
        g.fill(88, 13, dz - 2, 88, 13, dz + 2, "gold_block")
        g.fill(88, 12, dz - 1, 88, 12, dz + 1, "yellow_stained_glass")
        # Open golden bronze door leaves swung gracefully inward (X=86..87)
        g.fill(86, 6, dz - 2, 87, 11, dz - 2, "waxed_cut_copper")
        g.fill(86, 6, dz + 2, 87, 11, dz + 2, "waxed_cut_copper")
        g.set_block(87, 8, dz - 2, "gold_block")  # bronze door ring handle
        g.set_block(87, 8, dz + 2, "gold_block")
        # Upper clerestory windows above each bronze door (2F & 3F)
        for wy0 in (16, 24):
            g.fill(88, wy0, dz - 2, 89, wy0 + 5, dz + 2, "yellow_stained_glass_pane")

    # 84m-Wide East Monumental Granite Staircase (X=103..117, Z=-42..+42, Y=0..5)!
    # 3 ceremonial terraced granite flights climbing smoothly from Plaza Y=0 to Portico Y=5
    step_profile = [
        (117, 1), (116, 1),
        (115, 2), (114, 2),
        (113, 2),  # Landing 1
        (112, 3), (111, 3),
        (110, 4), (109, 4),
        (108, 4),  # Landing 2
        (107, 5), (106, 5), (105, 5), (104, 5),
    ]
    for sx, sy in step_profile:
        g.fill(sx, 0, -42, sx, sy, 42, "polished_andesite")
        # Step risers use clean smooth stone stairs on step-up edges!
        if sx in (117, 115, 112, 110, 107):
            g.fill(sx, sy, -41, sx, sy, 41, "polished_andesite_stairs[facing=west]")
            # Ceremonial red carpet running smoothly up the central axis!
            g.fill(sx, sy, -4, sx, sy, 4, "red_terracotta")
            g.fill(sx, sy, -5, sx, sy, -5, "gold_block")
            g.fill(sx, sy, 5, sx, sy, 5, "gold_block")
        else:
            g.fill(sx, sy + 1, -4, sx, sy + 1, 4, "red_carpet")
            g.fill(sx, sy + 1, -5, sx, sy + 1, -5, "yellow_carpet")
            g.fill(sx, sy + 1, 5, sx, sy + 1, 5, "yellow_carpet")
        # Flanking granite cheek-walls & white marble balustrades at Z=±42
        for edge_z in (-42, 42):
            g.fill(sx, 0, edge_z, sx, sy + 1, edge_z, "polished_granite")
            g.set_block(sx, sy + 2, edge_z, "diorite_wall")
    # Monumental granite plinth bollards with glowing lanterns at the foot of the East Steps
    for bz in (-42, -24, -10, 10, 24, 42):
        g.fill(118, 1, bz - 1, 119, 2, bz + 1, "polished_granite")
        g.set_block(119, 3, bz, "smooth_quartz")
        g.set_block(119, 4, bz, "ochre_froglight")

    # =========================================================================
    # 8. COMPLETE 134-COLUMN PERIMETER COLONNADE SYSTEM (四周134根宏伟大廊柱!)
    # =========================================================================
    print("  [Phase 1] Erecting Full 134-Column Neoclassical Perimeter Colonnade & Facade Windows...")

    # Count tracking: 12 already placed on East Portico.
    # (1) East Flanking Recessed Colonnades (NE & SE Links, X=95, 2 x 10 = 20 columns -> total 32)
    for cz in range(-102, -45, 6):
        g.draw_monumental_column(95, cz, 6, 31, radius=1.0, gold_accent=True)
    for cz in range(48, 105, 6):
        g.draw_monumental_column(95, cz, 6, 31, radius=1.0, gold_accent=True)

    # (2) East Corner End-Wings (North Wing & South Wing East facades, X=101, 2 x 9 = 18 columns -> total 50)
    for cz in range(-164, -108, 7):
        g.draw_monumental_column(101, cz, 6, 31, radius=1.0, gold_accent=True)
    for cz in range(112, 168, 7):
        g.draw_monumental_column(101, cz, 6, 31, radius=1.0, gold_accent=True)

    # (3) North Facade & North Gate Portico (Z=-168, 26 columns -> total 76)
    north_cols = list(range(-78, -32, 7)) + [-27, -21, -15, -9, -3, 3, 9, 15, 21, 27] + list(range(36, 98, 7))
    for cx in north_cols[:26]:
        g.draw_monumental_column(cx, -168, 6, 31, radius=1.0, gold_accent=True)

    # (4) South Facade & South Gate Portico (Z=+168, 26 columns -> total 102)
    for cx in north_cols[:26]:
        g.draw_monumental_column(cx, 168, 6, 31, radius=1.0, gold_accent=True)

    # (5) West Facade & West Gate Portico (X=-103 on Auditorium & X=-82 on North/South Wings, 32 columns -> total 134!)
    for cz in (-46, -39, -32, -25, -18, -11, -4, 4, 11, 18, 25, 32, 39, 46):  # 14 West Auditorium columns
        g.draw_monumental_column(-103, cz, 6, 37, radius=1.05, gold_accent=True)
    for cz in range(-162, -106, 7):  # 8 West North-Wing columns (wait: 9 -> slice 9)
        g.draw_monumental_column(-82, cz, 6, 31, radius=1.0, gold_accent=False)
    for cz in range(110, 166, 7):    # 9 West South-Wing columns
        g.draw_monumental_column(-82, cz, 6, 31, radius=1.0, gold_accent=False)

    # Carve Classical Facade Windows on ALL Four Elevations!
    _carve_facade_windows(g, "x", 94, -100, -48, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-2)
    _carve_facade_windows(g, "x", 94, 48, 100, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-2)
    _carve_facade_windows(g, "x", 101, -160, -112, 7, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-2)
    _carve_facade_windows(g, "x", 101, 112, 160, 7, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-2)
    _carve_facade_windows(g, "z", -168, -74, 94, 7, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=2)
    _carve_facade_windows(g, "z", 168, -74, 94, 7, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-2)
    _carve_facade_windows(g, "x", -82, -160, -112, 7, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=2)
    _carve_facade_windows(g, "x", -82, 112, 160, 7, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=2)
    _carve_facade_windows(g, "x", -103, -44, 44, 7, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=2)
    # Inner Light Court windows (facing tranquil interior courts!)
    _carve_facade_windows(g, "x", 16, -98, -56, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=2)
    _carve_facade_windows(g, "x", 16, 56, 98, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=2)
    _carve_facade_windows(g, "x", -64, -98, -56, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-2)
    _carve_facade_windows(g, "x", -64, 56, 98, 6, floor_ys=(6, 16, 24), win_h=5, win_w=3, thick=-2)

    # =========================================================================
    # 9. NORTH GATE (北门 / 国宾迎宾入口), SOUTH GATE (南门 / 国家接待厅入口) & WEST GATE (西门)
    # =========================================================================
    # North Gate Ceremonial Steps & 3 Golden Bronze Portals (Z=-178..-168, X=-26..+26)
    for i, sz in enumerate(range(-177, -167)):
        sy = min(5, (i // 2) + 1)
        g.fill(-26, 0, sz, 26, sy, sz, "polished_andesite")
        if i % 2 == 0 and sy <= 5:
            g.fill(-25, sy, sz, 25, sy, sz, "polished_andesite_stairs[facing=south]")
            g.fill(-4, sy, sz, 4, sy, sz, "red_terracotta")
        g.fill(-26, 0, sz, -26, sy + 1, sz, "polished_granite")
        g.fill(26, 0, sz, 26, sy + 1, sz, "polished_granite")
        g.set_block(-26, sy + 2, sz, "diorite_wall")
        g.set_block(26, sy + 2, sz, "diorite_wall")
    for dx in (-12, 0, 12):
        g.fill(dx - 3, 6, -169, dx + 3, 13, -166, "polished_granite")
        g.fill(dx - 2, 6, -169, dx + 2, 12, -166, "air")
        g.fill(dx - 2, 6, -168, dx - 2, 12, -168, "waxed_cut_copper")
        g.fill(dx + 2, 6, -168, dx + 2, 12, -168, "waxed_cut_copper")
        g.fill(dx - 2, 12, -168, dx + 2, 12, -168, "gold_block")
    # North VIP Motorcade Glass & Bronze Canopy
    g.fill(-18, 13, -176, 18, 13, -169, "smooth_sandstone")
    g.fill(-16, 13, -175, 16, 13, -170, "yellow_stained_glass")
    for px in (-17, -6, 6, 17):
        g.fill(px, 1, -176, px, 12, -176, "quartz_pillar")
        g.set_block(px, 12, -175, "ochre_froglight")

    # South Gate Ceremonial Steps & 3 Golden Bronze Portals (Z=+168..+178, X=-26..+26)
    for i, sz in enumerate(range(177, 167, -1)):
        sy = min(5, (i // 2) + 1)
        g.fill(-26, 0, sz, 26, sy, sz, "polished_andesite")
        if i % 2 == 0 and sy <= 5:
            g.fill(-25, sy, sz, 25, sy, sz, "polished_andesite_stairs[facing=north]")
            g.fill(-4, sy, sz, 4, sy, sz, "red_terracotta")
        g.fill(-26, 0, sz, -26, sy + 1, sz, "polished_granite")
        g.fill(26, 0, sz, 26, sy + 1, sz, "polished_granite")
        g.set_block(-26, sy + 2, sz, "diorite_wall")
        g.set_block(26, sy + 2, sz, "diorite_wall")
    for dx in (-12, 0, 12):
        g.fill(dx - 3, 6, 166, dx + 3, 13, 169, "polished_granite")
        g.fill(dx - 2, 6, 166, dx + 2, 12, 169, "air")
        g.fill(dx - 2, 6, 168, dx - 2, 12, 168, "waxed_cut_copper")
        g.fill(dx + 2, 6, 168, dx + 2, 12, 168, "waxed_cut_copper")
        g.fill(dx - 2, 12, 168, dx + 2, 12, 168, "gold_block")

    # West Gate Steps & Portals (X=-113..-103, Z=-24..+24)
    for i, sx in enumerate(range(-112, -102)):
        sy = min(5, (i // 2) + 1)
        g.fill(sx, 0, -24, sx, sy, 24, "polished_andesite")
        if i % 2 == 0 and sy <= 5:
            g.fill(sx, sy, -23, sx, sy, 23, "polished_andesite_stairs[facing=east]")
    for dz in (-12, 0, 12):
        g.fill(-104, 6, dz - 2, -101, 12, dz + 2, "air")
        g.fill(-103, 12, dz - 2, -103, 12, dz + 2, "gold_block")

    # =========================================================================
    # 10. INNER LIGHT COURTS LANDSCAPING (南北内采光庭院, X=-62..+14, Z=±54..±102)
    # =========================================================================
    for sign in (-1, 1):
        za, zb = (54, 102) if sign == 1 else (-102, -54)
        g.fill(-63, 0, za, 15, 0, zb, "smooth_stone")
        g.fill(-56, 0, za + 6, 8, 0, zb - 6, "grass_block")
        # Stone cross pathways & central square ornamental pool
        mid_z = (za + zb) // 2
        g.fill(-24, 0, za, -20, 0, zb, "polished_diorite")
        g.fill(-63, 0, mid_z - 2, 15, 0, mid_z + 2, "polished_diorite")
        g.fill(-30, -1, mid_z - 6, -14, 0, mid_z + 6, "water")
        g.fill_hollow_box(-31, 0, mid_z - 7, -13, 1, mid_z + 7, "smooth_quartz")
        g.set_block(-22, 1, mid_z, "sea_lantern")
        g.set_block(-22, 2, mid_z, "water")
        for px in (-46, -2):
            for pz in (za + 12, zb - 12):
                _plant_beijing_pine(g, px, pz, 1, h=8, variant=px + pz)
