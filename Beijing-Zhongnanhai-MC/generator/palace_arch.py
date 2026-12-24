"""
Authentic Ming & Qing Imperial Palace Architecture & Detailed Interior Furniture Engine
for 1:1 Scale Zhongnanhai (中南海).

Provides reusable, museum-grade Chinese official architectural modules:
- Sweeping concave Chinese glazed roofs (举折曲线 + 翼角飞檐起翘 + 吻兽):
    * 'yellow'       : Imperial Yellow Glazed Tiles (黄琉璃瓦 — bamboo_stairs + gold/yellow ridge)
    * 'yellow_green' : Yellow Glazed with Emerald Green Trim (黄琉璃瓦绿剪边 — Xinhuamen!)
    * 'green_yellow' : Emerald Green Glazed with Golden Trim (绿琉璃瓦黄剪边 — Ziguangge!)
    * 'grey'         : Beijing Imperial Grey Tube Tiles (青灰筒瓦 — Fengzeyuan, Xihuating, Chun'ouzhai!)
- Multi-tier White Marble Sumeru Platforms (汉白玉须弥座台基) + Balustrades (望柱栏板) + Dragon Ramps (丹陛御路)
- Painted HeXi Beams & Dougong Eave Brackets (青绿和玺彩画斗拱)
- Scarlet Lacquer Columns on Marble Plinths + Carved Lattice Doors/Windows + Hanging Red Palace Lanterns
- Exposed Interior Timber Trusses & Recessed Multi-Tier Octagonal Golden Caisson Ceilings (藻井!)
- Bespoke Walkable Furnished Interiors (Throne/Screen, Diplomatic Lounge, Conference Hall, Grand Auditorium,
  Scholarly Library/Study, Buddhist Three-Buddha Altar, 7-Tier Thousand-Buddha Pagoda, Imperial Stele,
  Indoor Flowing-Cup Canal, Classical Bedroom, Painted Pleasure Boats & Covered Corridors!).
"""

from __future__ import annotations

import math
from typing import Dict, Optional, Tuple

from world_grid import WorldGrid


ROOF_PALETTES: Dict[str, Dict[str, str]] = {
    "yellow": {
        "solid": "bamboo_planks",
        "stair": "bamboo_stairs",
        "slab": "bamboo_slab",
        "trim": "gold_block",
        "ridge": "yellow_concrete",
        "beast": "gold_block",
        "eave_under": "warped_planks",
    },
    "yellow_green": {
        "solid": "bamboo_planks",
        "stair": "bamboo_stairs",
        "slab": "bamboo_slab",
        "trim": "dark_prismarine",
        "ridge": "yellow_concrete",
        "beast": "gold_block",
        "eave_under": "warped_planks",
    },
    "green_yellow": {
        "solid": "dark_prismarine",
        "stair": "dark_prismarine_stairs",
        "slab": "dark_prismarine_slab",
        "trim": "gold_block",
        "ridge": "bamboo_planks",
        "beast": "gold_block",
        "eave_under": "warped_planks",
    },
    "grey": {
        "solid": "deepslate_tiles",
        "stair": "deepslate_tile_stairs",
        "slab": "deepslate_tile_slab",
        "trim": "polished_deepslate",
        "ridge": "polished_deepslate",
        "beast": "polished_andesite",
        "eave_under": "spruce_planks",
    },
}


def build_marble_platform(
    g: WorldGrid,
    x0: int,
    z0: int,
    x1: int,
    z1: int,
    y_base: int,
    height: int = 2,
    stair_sides: Tuple[str, ...] = ("south",),
    has_dragon_ramp: bool = True,
    balustrade: bool = True,
) -> int:
    """
    Build a carved White Marble Sumeru Platform (汉白玉须弥座台基) from y_base up height blocks,
    with marble balustrades (望柱栏板) and grand central triple staircase + carved dragon ramp (丹陛御路).
    Returns floor top Y (`y_base + height`).
    """
    y_top = y_base + height
    # Lower carved molding & main marble body
    g.fill(x0, y_base, z0, x1, y_top, z1, "smooth_quartz")
    if height >= 2:
        g.fill_hollow_box(x0, y_base, z0, x1, y_base, z1, "quartz_bricks")
        g.fill_hollow_box(x0, y_base + 1, z0, x1, y_base + 1, z1, "chiseled_quartz_block")
    # Decorative courtyard flagstone deck inside platform
    g.fill(x0 + 1, y_top, z0 + 1, x1 - 1, y_top, z1 - 1, "polished_diorite")
    for z in range(z0 + 2, z1 - 1, 3):
        g.fill(x0 + 2, y_top, z, x1 - 2, y_top, z, "smooth_quartz")

    cx = (x0 + x1) // 2
    cz = (z0 + z1) // 2

    # White marble balustrades with carved Wangzhu posts every 4 blocks
    if balustrade:
        for x in range(x0, x1 + 1):
            for z_edge in (z0, z1):
                is_post = (x == x0 or x == x1 or (x - x0) % 4 == 0)
                g.set_block(x, y_top + 1, z_edge, "quartz_pillar" if is_post else "diorite_wall")
                if is_post:
                    g.set_block(x, y_top + 2, z_edge, "smooth_quartz_slab[type=bottom]")
        for z in range(z0, z1 + 1):
            for x_edge in (x0, x1):
                is_post = (z == z0 or z == z1 or (z - z0) % 4 == 0)
                g.set_block(x_edge, y_top + 1, z, "quartz_pillar" if is_post else "diorite_wall")
                if is_post:
                    g.set_block(x_edge, y_top + 2, z, "smooth_quartz_slab[type=bottom]")

    # Grand Marble Staircases & Carved Imperial Dragon Ramp (丹陛御路)
    stair_hw = 4 if (x1 - x0) >= 24 else 2
    for side in stair_sides:
        if side == "south":
            # Clear balustrade opening
            g.fill(cx - stair_hw, y_top + 1, z1, cx + stair_hw, y_top + 3, z1, "air")
            for step in range(height + 1):
                sz = z1 + 1 + step
                sy = y_top - step
                for ox in range(-stair_hw, stair_hw + 1):
                    if has_dragon_ramp and stair_hw >= 4 and abs(ox) <= 1:
                        g.set_block(cx + ox, sy, sz, "chiseled_quartz_block")
                    else:
                        g.set_block(cx + ox, sy, sz, "smooth_quartz_stairs[facing=north]")
                    g.fill(cx + ox, y_base, sz, cx + ox, sy - 1, sz, "smooth_quartz")
                # Flanking marble cheek walls
                for flank in (-stair_hw - 1, stair_hw + 1):
                    g.fill(cx + flank, y_base, sz, cx + flank, sy, sz, "quartz_bricks")
                    g.set_block(cx + flank, sy + 1, sz, "smooth_quartz_slab[type=bottom]")
        elif side == "north":
            g.fill(cx - stair_hw, y_top + 1, z0, cx + stair_hw, y_top + 3, z0, "air")
            for step in range(height + 1):
                sz = z0 - 1 - step
                sy = y_top - step
                for ox in range(-stair_hw, stair_hw + 1):
                    if has_dragon_ramp and stair_hw >= 4 and abs(ox) <= 1:
                        g.set_block(cx + ox, sy, sz, "chiseled_quartz_block")
                    else:
                        g.set_block(cx + ox, sy, sz, "smooth_quartz_stairs[facing=south]")
                    g.fill(cx + ox, y_base, sz, cx + ox, sy - 1, sz, "smooth_quartz")
                for flank in (-stair_hw - 1, stair_hw + 1):
                    g.fill(cx + flank, y_base, sz, cx + flank, sy, sz, "quartz_bricks")
                    g.set_block(cx + flank, sy + 1, sz, "smooth_quartz_slab[type=bottom]")
        elif side == "east":
            shw = min(stair_hw, max(2, (z1 - z0) // 6))
            g.fill(x1, y_top + 1, cz - shw, x1, y_top + 3, cz + shw, "air")
            for step in range(height + 1):
                sx = x1 + 1 + step
                sy = y_top - step
                for oz in range(-shw, shw + 1):
                    if has_dragon_ramp and shw >= 3 and abs(oz) <= 1:
                        g.set_block(sx, sy, cz + oz, "chiseled_quartz_block")
                    else:
                        g.set_block(sx, sy, cz + oz, "smooth_quartz_stairs[facing=west]")
                    g.fill(sx, y_base, cz + oz, sx, sy - 1, cz + oz, "smooth_quartz")
                for flank in (-shw - 1, shw + 1):
                    g.fill(sx, y_base, cz + flank, sx, sy, cz + flank, "quartz_bricks")
                    g.set_block(sx, sy + 1, cz + flank, "smooth_quartz_slab[type=bottom]")
        elif side == "west":
            shw = min(stair_hw, max(2, (z1 - z0) // 6))
            g.fill(x0, y_top + 1, cz - shw, x0, y_top + 3, cz + shw, "air")
            for step in range(height + 1):
                sx = x0 - 1 - step
                sy = y_top - step
                for oz in range(-shw, shw + 1):
                    if has_dragon_ramp and shw >= 3 and abs(oz) <= 1:
                        g.set_block(sx, sy, cz + oz, "chiseled_quartz_block")
                    else:
                        g.set_block(sx, sy, cz + oz, "smooth_quartz_stairs[facing=east]")
                    g.fill(sx, y_base, cz + oz, sx, sy - 1, cz + oz, "smooth_quartz")
                for flank in (-shw - 1, shw + 1):
                    g.fill(sx, y_base, cz + flank, sx, sy, cz + flank, "quartz_bricks")
                    g.set_block(sx, sy + 1, cz + flank, "smooth_quartz_slab[type=bottom]")
    return y_top


def build_chinese_roof(
    g: WorldGrid,
    x0: int,
    z0: int,
    x1: int,
    z1: int,
    y_eave: int,
    style: str = "xieshan",
    color: str = "yellow",
    overhang: int = 3,
    ridge_axis: str = "x",
) -> int:
    """
    Build a sweeping concave Chinese Imperial Roof with upturned flying corners (翼角飞檐起翘),
    glazed trim edging (剪边), main ridge (正脊), and golden dragon finials (吻兽).

    style:
      - 'xieshan'   : 歇山顶 (Hip-and-Gable Imperial Roof)
      - 'juanpeng'  : 卷棚歇山顶 (Rolled-Ridge Hip-and-Gable, e.g. Xinhuamen!)
      - 'wudian'    : 庑殿顶 (Full Imperial Hip Roof, e.g. Ziguangge!)
      - 'yingshan'  : 硬山顶 (Classical Beijing Gable Roof, e.g. Siheyuan!)
      - 'cuanjian'  : 四角攒尖顶 (Pyramidal Pavilion Roof, e.g. Chun'ouzhai!)
    Returns ridge apex Y.
    """
    pal = ROOF_PALETTES[color]
    b_solid = g.b(pal["solid"])
    b_trim = g.b(pal["trim"])
    b_ridge = g.b(pal["ridge"])
    b_beast = g.b(pal["beast"])
    b_under = g.b(pal["eave_under"])
    b_gold = g.b("gold_block")
    b_red = g.b("red_terracotta")
    b_cyan = g.b("cyan_terracotta")
    st_n = g.b(f"{pal['stair']}[facing=north]")
    st_s = g.b(f"{pal['stair']}[facing=south]")
    st_e = g.b(f"{pal['stair']}[facing=east]")
    st_w = g.b(f"{pal['stair']}[facing=west]")
    b_slab = g.b(f"{pal['slab']}[type=bottom]")

    rx0, rx1 = x0 - overhang, x1 + overhang
    rz0, rz1 = z0 - overhang, z1 + overhang
    W = rx1 - rx0
    D = rz1 - rz0
    cx = (rx0 + rx1) / 2.0
    cz = (rz0 + rz1) / 2.0

    # Determine primary span across the sloped faces
    if style == "cuanjian":
        half_span = max(W, D) / 2.0
    elif ridge_axis == "x":
        half_span = D / 2.0
    else:
        half_span = W / 2.0

    roof_h = max(4, int(round(half_span * 0.62)))
    if style == "juanpeng":
        roof_h = max(4, int(round(half_span * 0.52)))

    # 1. Supporting Dougong wooden eave soffit right under overhang
    g.fill_hollow_box(rx0 + 1, y_eave - 1, rz0 + 1, rx1 - 1, y_eave - 1, rz1 - 1, b_under)

    # 2. Compute roof surface height at every (x, z)
    for z in range(rz0, rz1 + 1):
        for x in range(rx0, rx1 + 1):
            dx = abs(x - cx)
            dz = abs(z - cz)
            hx = W / 2.0
            hz = D / 2.0
            nx = dx / max(hx, 1.0)
            nz = dz / max(hz, 1.0)

            # Determine normalized distance from ridge (0 = at ridge, 1 = at outer eave)
            if style == "cuanjian":
                u = max(nx, nz)
            elif style == "yingshan":
                u = nz if ridge_axis == "x" else nx
            elif style == "wudian":
                if ridge_axis == "x":
                    ridge_hl = max(0.0, hx - hz * 0.72)
                    u_x = max(0.0, (dx - ridge_hl) / max(hx - ridge_hl, 1.0))
                    u = max(nz, u_x)
                else:
                    ridge_hl = max(0.0, hz - hx * 0.72)
                    u_z = max(0.0, (dz - ridge_hl) / max(hz - ridge_hl, 1.0))
                    u = max(nx, u_z)
            else:
                # xieshan or juanpeng: lower half is hipped, upper half has recessed vertical gable!
                if ridge_axis == "x":
                    gable_hl = max(1.0, hx - hz * 0.42)
                    if dx <= gable_hl:
                        u = nz
                    else:
                        u_x = (dx - gable_hl) / max(hx - gable_hl, 1.0)
                        # Lower hip reaches up to 55% height, then gable wall rises cleanly
                        u = max(nz, 0.42 + 0.58 * u_x)
                else:
                    gable_hl = max(1.0, hz - hx * 0.42)
                    if dz <= gable_hl:
                        u = nx
                    else:
                        u_z = (dz - gable_hl) / max(hz - gable_hl, 1.0)
                        u = max(nx, 0.42 + 0.58 * u_z)

            u = min(1.0, max(0.0, u))
            # Authentic Chinese concave 举折 curve: h(u) = roof_h * (1 - u)^1.35
            if style == "juanpeng":
                # Smoothly rounded top ridge (卷棚顶 — no sharp ridge crest!)
                h_val = roof_h * (1.0 - (u ** 1.45)) * (1.0 - 0.14 * math.exp(-u * 6.0))
            else:
                h_val = roof_h * ((1.0 - u) ** 1.32)

            # Iconic upturned flying eave corners (翼角飞檐起翘!)
            corner_prox = max(0.0, (nx - 0.72) / 0.28) * max(0.0, (nz - 0.72) / 0.28)
            fly_up = 2.1 * (corner_prox ** 1.4) if style != "yingshan" else 0.0

            ry = y_eave + int(round(h_val + fly_up))
            is_outer_rim = (x in (rx0, rx1)) or (z in (rz0, rz1))
            is_trim_band = (x in (rx0, rx0 + 1, rx1 - 1, rx1)) or (z in (rz0, rz0 + 1, rz1 - 1, rz1))
            is_hip_diag = (style != "yingshan") and (abs(nx - nz) < 0.09) and (u > 0.35)

            # Choose block: glazed trim along outer border (剪边!), ribbed stairs on slope, ridge crest at apex
            if u < 0.07 and style != "juanpeng":
                blk = b_ridge
            elif is_outer_rim or is_hip_diag:
                blk = b_trim if color in ("yellow_green", "green_yellow") else b_solid
                if is_outer_rim and fly_up > 1.0:
                    blk = b_beast
            elif is_trim_band and color in ("yellow_green", "green_yellow"):
                blk = b_trim
            else:
                # Oriented stair tiles on gentle slope for ultra-crisp Chinese curved tile ribs!
                if ridge_axis == "x" and (style == "yingshan" or nz >= nx):
                    blk = st_n if z > cz else st_s
                elif ridge_axis == "z" and (style == "yingshan" or nx >= nz):
                    blk = st_w if x > cx else st_e
                else:
                    if nx > nz:
                        blk = st_w if x > cx else st_e
                    else:
                        blk = st_n if z > cz else st_s

            g.set_block(x, ry, z, blk)
            # Solid roof backing underneath so no daylight leaks through sloped stair corners!
            if ry > y_eave:
                g.set_block(x, ry - 1, z, b_solid if not is_outer_rim else b_under)

            # Fill decorative painted gable triangle on Xieshan / Yingshan ends!
            if style in ("xieshan", "juanpeng"):
                if ridge_axis == "x":
                    gable_hl = max(1.0, hx - hz * 0.42)
                    if abs(dx - gable_hl) <= 0.7 and dz < hz - 1:
                        y_hip = y_eave + int(round(roof_h * ((1.0 - 0.42) ** 1.32)))
                        for gy in range(y_hip, ry):
                            g.set_block(x, gy, z, b_red if (gy - y_hip) % 2 == 0 else b_cyan)
                else:
                    gable_hl = max(1.0, hz - hx * 0.42)
                    if abs(dz - gable_hl) <= 0.7 and dx < hx - 1:
                        y_hip = y_eave + int(round(roof_h * ((1.0 - 0.42) ** 1.32)))
                        for gy in range(y_hip, ry):
                            g.set_block(x, gy, z, b_red if (gy - y_hip) % 2 == 0 else b_cyan)
            elif style == "yingshan":
                if (ridge_axis == "x" and x in (x0, x1)) or (ridge_axis == "z" and z in (z0, z1)):
                    for gy in range(y_eave, ry):
                        g.set_block(x, gy, z, "polished_andesite" if color == "grey" else b_red)

    apex_y = y_eave + roof_h
    # 3. Imperial Main Ridge Crest & Golden Dragon Finials (正脊与大吻兽!)
    if style == "cuanjian":
        # Golden lotus宝顶 finial at center apex!
        icx, icz = int(round(cx)), int(round(cz))
        g.set_block(icx, apex_y + 1, icz, b_beast)
        g.set_block(icx, apex_y + 2, icz, b_beast)
        g.set_block(icx, apex_y + 3, icz, "lightning_rod")
    elif style != "juanpeng":
        if ridge_axis == "x":
            r_hl = int(round(max(1.0, (W / 2.0) - (D / 2.0) * (0.72 if style == "wudian" else (0.42 if style == "xieshan" else 0.0)))))
            icx, icz = int(round(cx)), int(round(cz))
            g.fill(icx - r_hl, apex_y + 1, icz, icx + r_hl, apex_y + 1, icz, b_ridge)
            # Golden Chiwen Dragon Finials (鸱吻) at both ridge ends!
            for ex in (icx - r_hl, icx + r_hl):
                g.set_block(ex, apex_y + 1, icz, b_beast)
                g.set_block(ex, apex_y + 2, icz, b_beast)
                g.set_block(ex, apex_y + 3, icz, b_slab)
        else:
            r_hl = int(round(max(1.0, (D / 2.0) - (W / 2.0) * (0.72 if style == "wudian" else (0.42 if style == "xieshan" else 0.0)))))
            icx, icz = int(round(cx)), int(round(cz))
            g.fill(icx, apex_y + 1, icz - r_hl, icx, apex_y + 1, icz + r_hl, b_ridge)
            for ez in (icz - r_hl, icz + r_hl):
                g.set_block(icx, apex_y + 1, ez, b_beast)
                g.set_block(icx, apex_y + 2, ez, b_beast)
                g.set_block(icx, apex_y + 3, ez, b_slab)

    return apex_y + 2


def build_octagonal_pavilion_roof(
    g: WorldGrid,
    cx: int,
    cz: int,
    y_eave: int,
    radius: float,
    color: str = "yellow",
    double_eave: bool = False,
) -> int:
    """Build an authentic octagonal/circular upturned Chinese pavilion roof (八角/圆形攒尖顶)."""
    pal = ROOF_PALETTES[color]
    b_solid = g.b(pal["solid"])
    b_trim = g.b(pal["trim"])
    b_beast = g.b(pal["beast"])
    b_under = g.b(pal["eave_under"])
    b_slab = g.b(f"{pal['slab']}[type=bottom]")

    ir = int(math.ceil(radius + 2))
    h_roof = max(5, int(round(radius * 0.85)))

    if double_eave:
        # Lower eave skirt
        for oz in range(-ir, ir + 1):
            for ox in range(-ir, ir + 1):
                d = math.hypot(ox, oz)
                if radius * 0.62 <= d <= radius + 0.5:
                    ang = math.atan2(oz, ox)
                    rib = abs(math.sin(ang * 4.0)) < 0.14
                    t = (d - radius * 0.62) / max(radius * 0.38, 1.0)
                    fly = 1.4 if (rib and t > 0.78) else 0.0
                    ry = y_eave + int(round((1.0 - t) * 3.0 + fly))
                    g.set_block(cx + ox, ry, cz + oz, b_trim if (rib or d > radius - 0.6) else b_solid)
                    g.set_block(cx + ox, ry - 1, cz + oz, b_under)
        y_eave += 4
        radius *= 0.74
        ir = int(math.ceil(radius + 2))
        h_roof = max(5, int(round(radius * 0.92)))

    for oz in range(-ir, ir + 1):
        for ox in range(-ir, ir + 1):
            d = math.hypot(ox, oz)
            if d > radius + 0.5:
                continue
            t = min(1.0, d / max(radius, 1.0))
            ang = math.atan2(oz, ox)
            rib = abs(math.sin(ang * 4.0)) < 0.14
            fly = 1.6 * (t ** 2) if (rib and t > 0.72) else 0.0
            ry = y_eave + int(round(h_roof * (max(0.0, 1.0 - t) ** 1.32) + fly))
            blk = b_trim if (rib or d >= radius - 0.8) else b_solid
            g.set_block(cx + ox, ry, cz + oz, blk)
            if ry > y_eave:
                g.set_block(cx + ox, ry - 1, cz + oz, b_solid)

    apex = y_eave + h_roof
    g.set_block(cx, apex + 1, cz, b_beast)
    g.set_block(cx, apex + 2, cz, b_beast)
    g.set_block(cx, apex + 3, cz, "lightning_rod")
    return apex + 3


def build_caisson_ceiling(
    g: WorldGrid,
    cx: int,
    cz: int,
    y_ceil: int,
    half_w: int,
    half_d: int,
    imperial_gold: bool = True,
) -> None:
    """
    Build an exposed Ming/Qing imperial painted beam ceiling + recessed multi-tier
    Octagonal Golden Caisson Ceiling (金龙藻井天花) with hanging palace chandelier!
    """
    b_beam = g.b("stripped_crimson_hyphae[axis=x]")
    b_beam_z = g.b("stripped_crimson_hyphae[axis=z]")
    b_paint_c = g.b("warped_planks" if imperial_gold else "spruce_planks")
    b_paint_b = g.b("cyan_terracotta" if imperial_gold else "dark_oak_planks")
    b_gold = g.b("gold_block" if imperial_gold else "stripped_oak_wood")
    b_light = g.b("ochre_froglight")

    # Main flat coffered timber ceiling grid
    g.fill(cx - half_w + 1, y_ceil, cz - half_d + 1, cx + half_w - 1, y_ceil, cz + half_d - 1, b_paint_b)
    for x in range(cx - half_w + 2, cx + half_w - 1, 4):
        g.fill(x, y_ceil, cz - half_d + 1, x, y_ceil, cz + half_d - 1, b_beam_z)
        g.fill(x, y_ceil - 1, cz - half_d + 1, x, y_ceil - 1, cz + half_d - 1, b_paint_c)
    for z in range(cz - half_d + 2, cz + half_d - 1, 4):
        g.fill(cx - half_w + 1, y_ceil, z, cx + half_w - 1, y_ceil, z, b_beam)

    # Exposed ceiling perimeter warm palace lanterns so EVERY hall interior is warmly lit!
    for lx in range(cx - half_w + 3, cx + half_w - 2, 6):
        for lz in (cz - half_d + 2, cz + half_d - 2):
            g.set_block(lx, y_ceil - 1, lz, "lantern[hanging=true]")

    # Recessed central multi-tier octagonal Caisson Dome (藻井!)
    r_c = min(half_w - 2, half_d - 2, 5)
    if r_c >= 3:
        # Tier 1 recess (+1)
        g.fill(cx - r_c, y_ceil, cz - r_c, cx + r_c, y_ceil, cz + r_c, "air")
        g.fill_hollow_box(cx - r_c, y_ceil, cz - r_c, cx + r_c, y_ceil, cz + r_c, b_gold)
        g.fill(cx - r_c, y_ceil + 1, cz - r_c, cx + r_c, y_ceil + 1, cz + r_c, b_paint_c)
        # Tier 2 octagon recess (+2)
        r2 = r_c - 1
        g.fill(cx - r2, y_ceil + 1, cz - r2, cx + r2, y_ceil + 1, cz + r2, "air")
        g.fill_hollow_box(cx - r2, y_ceil + 1, cz - r2, cx + r2, y_ceil + 1, cz + r2, b_gold)
        g.fill(cx - r2, y_ceil + 2, cz - r2, cx + r2, y_ceil + 2, cz + r2, b_gold)
        # Glowing Imperial Dragon Pearl Chandelier hanging from Caisson apex!
        g.set_block(cx, y_ceil + 2, cz, b_light)
        g.set_block(cx, y_ceil + 1, cz, "chain")
        g.set_block(cx, y_ceil, cz, "chain")
        g.set_block(cx, y_ceil - 1, cz, b_light)
        for dx, dz in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
            g.set_block(cx + dx, y_ceil - 1, cz + dz, "lantern[hanging=true]")


def build_imperial_hall(
    g: WorldGrid,
    cx: int,
    cz: int,
    y_ground: int,
    half_w: int,
    half_d: int,
    wall_h: int = 7,
    platform_h: int = 2,
    roof_style: str = "xieshan",
    roof_color: str = "yellow",
    double_eave: bool = False,
    two_story: bool = False,
    wall_style: str = "imperial_red",
    front_side: str = "south",
    stair_sides: Optional[Tuple[str, ...]] = None,
    has_dragon_ramp: bool = True,
    ridge_axis: str = "x",
    plaque_text: Optional[str] = None,
) -> Dict[str, int]:
    """
    Build a complete 1:1 Chinese Imperial Palace Hall with:
    - Carved White Marble Sumeru Platform + Balustrades + Dragon Ramp Staircases
    - Outer Veranda (回廊), Scarlet Lacquer Columns on Marble Plinths, Lattice Windows & Walkable Doors
    - Painted HeXi Beams & Dougong Eave Brackets + Hanging Red Palace Lanterns
    - Concave Glazed Roof (Single or Double Eave) + Exposed Beams & Golden Caisson Ceiling!
    - Optional full walkable 2nd Floor with interior timber staircase!
    Returns interior coordinate dictionary for immediate bespoke furnishing.
    """
    if stair_sides is None:
        stair_sides = (front_side,)

    # 1. Marble Platform extending 4 blocks beyond walls for authentic imperial veranda (丹墀/月台)!
    px0, px1 = cx - half_w - 4, cx + half_w + 4
    pz0, pz1 = cz - half_d - 4, cz + half_d + 4
    y_floor = build_marble_platform(
        g, px0, pz0, px1, pz1, y_ground,
        height=platform_h,
        stair_sides=stair_sides,
        has_dragon_ramp=has_dragon_ramp,
        balustrade=(platform_h >= 2),
    )

    x0, x1 = cx - half_w, cx + half_w
    z0, z1 = cz - half_d, cz + half_d

    # Wall material palette
    if wall_style == "imperial_red":
        b_wall = g.b("red_terracotta")
        b_col = g.b("crimson_hyphae")
        b_base = g.b("smooth_quartz")
        b_frieze1 = g.b("cyan_terracotta")
        b_frieze2 = g.b("warped_planks")
        b_frieze3 = g.b("gold_block")
        b_win = g.b("yellow_stained_glass_pane")
        b_floor = g.b("polished_deepslate")
        b_floor2 = g.b("polished_blackstone")
    else:  # Beijing grey-brick courtyard style (丰泽园 / 西花厅 / 静谷)
        b_wall = g.b("polished_andesite")
        b_col = g.b("red_terracotta")
        b_base = g.b("stone_bricks")
        b_frieze1 = g.b("spruce_planks")
        b_frieze2 = g.b("cyan_terracotta")
        b_frieze3 = g.b("dark_oak_planks")
        b_win = g.b("white_stained_glass_pane")
        b_floor = g.b("smooth_stone")
        b_floor2 = g.b("polished_andesite")

    total_h = (wall_h * 2 + 1) if two_story else wall_h
    y_eave = y_floor + total_h + 1

    # 2. Clear interior air & lay polished Jinzhuan Imperial Floor Pattern (金砖墁地!)
    g.fill(x0, y_floor + 1, z0, x1, y_eave + 4, z1, "air")
    for z in range(z0 + 1, z1):
        for x in range(x0 + 1, x1):
            g.set_block(x, y_floor, z, b_floor if ((x // 2 + z // 2) % 2 == 0) else b_floor2)

    # Helper to build one story's walls, scarlet columns, lattice windows & HeXi frieze
    def build_story_shell(y_st: int, h_st: int, is_ground: bool) -> None:
        # Solid wall perimeter
        g.fill_hollow_box(x0, y_st + 1, z0, x1, y_st + h_st - 2, z1, b_wall)
        # Marble/stone wainscot plinth at bottom of walls
        g.fill_hollow_box(x0, y_st + 1, z0, x1, y_st + 1, z1, b_base)
        # Authentic Painted HeXi Beams & Dougong Eave Frieze (青绿和玺彩画!)
        g.fill_hollow_box(x0, y_st + h_st - 1, z0, x1, y_st + h_st - 1, z1, b_frieze1)
        g.fill_hollow_box(x0, y_st + h_st, z0, x1, y_st + h_st, z1, b_frieze2)
        # Gold bracket studs (斗拱节奏) every 2 blocks under eave
        for x in range(x0, x1 + 1, 2):
            g.set_block(x, y_st + h_st, z0 - 1, b_frieze3)
            g.set_block(x, y_st + h_st, z1 + 1, b_frieze3)
        for z in range(z0, z1 + 1, 2):
            g.set_block(x0 - 1, y_st + h_st, z, b_frieze3)
            g.set_block(x1 + 1, y_st + h_st, z, b_frieze3)

        # Scarlet Lacquer Columns & Lattice Windows on all 4 facades (bay spacing = 5 blocks!)
        bay = 5
        for x in range(x0, x1 + 1):
            is_pillar = (x == x0 or x == x1 or ((x - x0) % bay == 0))
            for z_f in (z0, z1):
                if is_pillar:
                    g.set_block(x, y_st + 1, z_f, "smooth_quartz")  # Marble column plinth (柱础)
                    g.fill(x, y_st + 2, z_f, x, y_st + h_st - 1, z_f, b_col)
                else:
                    # Carved lattice windows in bays
                    if abs(x - x0) > 1 and abs(x - x1) > 1:
                        g.fill(x, y_st + 3, z_f, x, y_st + h_st - 3, z_f, b_win)
                        g.set_block(x, y_st + 2, z_f, "crimson_planks" if wall_style == "imperial_red" else "spruce_planks")
        for z in range(z0, z1 + 1):
            is_pillar = (z == z0 or z == z1 or ((z - z0) % bay == 0))
            for x_f in (x0, x1):
                if is_pillar:
                    g.set_block(x_f, y_st + 1, z, "smooth_quartz")
                    g.fill(x_f, y_st + 2, z, x_f, y_st + h_st - 1, z, b_col)
                else:
                    if abs(z - z0) > 1 and abs(z - z1) > 1:
                        g.fill(x_f, y_st + 3, z, x_f, y_st + h_st - 3, z, b_win)
                        g.set_block(x_f, y_st + 2, z, "crimson_planks" if wall_style == "imperial_red" else "spruce_planks")

        # Outer Veranda Pillars (廊柱) & Hanging Red Palace Lanterns on ground floor!
        if is_ground:
            for x in range(x0, x1 + 1, bay):
                for z_v, z_l in [(z0 - 2, z0 - 2), (z1 + 2, z1 + 2)]:
                    if pz0 + 1 <= z_v <= pz1 - 1:
                        g.set_block(x, y_st + 1, z_v, "smooth_quartz")
                        g.fill(x, y_st + 2, z_v, x, y_st + h_st - 1, z_v, b_col)
                        g.set_block(x, y_st + h_st, z_v, b_frieze1)
                if x + 2 < x1:
                    # Hanging red palace lantern between every veranda column!
                    for z_v in (z0 - 2, z1 + 2):
                        if pz0 + 1 <= z_v <= pz1 - 1:
                            g.set_block(x + 2, y_st + h_st - 1, z_v, "chain")
                            g.set_block(x + 2, y_st + h_st - 2, z_v, "lantern[hanging=true]")
            for z in range(z0, z1 + 1, bay):
                for x_v in (x0 - 2, x1 + 2):
                    if px0 + 1 <= x_v <= px1 - 1:
                        g.set_block(x_v, y_st + 1, z, "smooth_quartz")
                        g.fill(x_v, y_st + 2, z, x_v, y_st + h_st - 1, z, b_col)
                        g.set_block(x_v, y_st + h_st, z, b_frieze1)

        # Open Walkable Grand Doorways (height 4, width 3 or 5) on entrance sides!
        if is_ground:
            dw = 2 if half_w >= 12 else 1
            for side in stair_sides:
                if side == "south":
                    g.fill(cx - dw, y_st + 1, z1, cx + dw, y_st + 4, z1, "air")
                    # Imperial Golden Plaque (匾额) above doorway!
                    g.fill(cx - 2, y_st + 5, z1 + 1, cx + 2, y_st + 6, z1 + 1, "blue_concrete" if wall_style == "imperial_red" else "black_concrete")
                    g.fill(cx - 1, y_st + 5, z1 + 1, cx + 1, y_st + 5, z1 + 1, "gold_block")
                elif side == "north":
                    g.fill(cx - dw, y_st + 1, z0, cx + dw, y_st + 4, z0, "air")
                    g.fill(cx - 2, y_st + 5, z0 - 1, cx + 2, y_st + 6, z0 - 1, "blue_concrete" if wall_style == "imperial_red" else "black_concrete")
                    g.fill(cx - 1, y_st + 5, z0 - 1, cx + 1, y_st + 5, z0 - 1, "gold_block")
                elif side == "east":
                    g.fill(x1, y_st + 1, cz - dw, x1, y_st + 4, cz + dw, "air")
                    g.fill(x1 + 1, y_st + 5, cz - 2, x1 + 1, y_st + 6, cz + 2, "blue_concrete")
                    g.fill(x1 + 1, y_st + 5, cz - 1, x1 + 1, y_st + 5, cz + 1, "gold_block")
                elif side == "west":
                    g.fill(x0, y_st + 1, cz - dw, x0, y_st + 4, cz + dw, "air")
                    g.fill(x0 - 1, y_st + 5, cz - 2, x0 - 1, y_st + 6, cz + 2, "blue_concrete")
                    g.fill(x0 - 1, y_st + 5, cz - 1, x0 - 1, y_st + 5, cz + 1, "gold_block")

    build_story_shell(y_floor, wall_h, is_ground=True)

    # Interior Structural Gold/Scarlet Colonnade (金柱) inside large halls!
    if half_w >= 11 and half_d >= 7:
        for ix in (cx - half_w + 5, cx + half_w - 5):
            for iz in (cz - half_d + 4, cz + half_d - 4):
                g.set_block(ix, y_floor + 1, iz, "smooth_quartz")
                g.fill(ix, y_floor + 2, iz, ix, y_floor + wall_h - 1, iz, b_col)

    y_floor2 = y_floor + wall_h + 1
    if two_story:
        # 1st floor intermediate double-eave skirt (腰檐!)
        pal = ROOF_PALETTES[roof_color]
        b_st_n = g.b(f"{pal['stair']}[facing=north]")
        b_st_s = g.b(f"{pal['stair']}[facing=south]")
        b_st_e = g.b(f"{pal['stair']}[facing=east]")
        b_st_w = g.b(f"{pal['stair']}[facing=west]")
        b_trim = g.b(pal["trim"])
        for step_e in range(3):
            ey = y_floor2 - step_e
            g.fill(x0 - 1 - step_e, ey, z0 - 1 - step_e, x1 + 1 + step_e, ey, z0 - 1 - step_e, b_trim if step_e == 2 else b_st_s)
            g.fill(x0 - 1 - step_e, ey, z1 + 1 + step_e, x1 + 1 + step_e, ey, z1 + 1 + step_e, b_trim if step_e == 2 else b_st_n)
            g.fill(x0 - 1 - step_e, ey, z0 - 1 - step_e, x0 - 1 - step_e, ey, z1 + 1 + step_e, b_trim if step_e == 2 else b_st_e)
            g.fill(x1 + 1 + step_e, ey, z0 - 1 - step_e, x1 + 1 + step_e, ey, z1 + 1 + step_e, b_trim if step_e == 2 else b_st_w)

        # 2nd floor timber deck & upper story walls
        g.fill(x0 + 1, y_floor2, z0 + 1, x1 - 1, y_floor2, z1 - 1, "dark_oak_planks")
        build_story_shell(y_floor2, wall_h, is_ground=False)

        # Interior grand wooden staircase ascending from 1F to 2F cleanly along east interior bay!
        st_x = x1 - 3
        for s_i in range(wall_h + 1):
            sy = y_floor + 1 + s_i
            sz = cz - 3 + s_i
            if sz < z1 - 1:
                g.fill(st_x - 1, sy, sz, st_x + 1, sy, sz, "dark_oak_stairs[facing=south]")
                g.fill(st_x - 1, sy + 1, sz, st_x + 1, sy + 4, sz, "air")
                g.set_block(st_x - 2, sy + 1, sz, "dark_oak_fence")
        # Open stairwell in 2F floor
        g.fill(st_x - 1, y_floor2, cz - 3, st_x + 1, y_floor2, min(z1 - 2, cz - 3 + wall_h), "air")
    elif double_eave:
        # True Double-Eave Single-Tall Hall (重檐大殿, e.g. 万善殿 / 涵元殿!)
        pal = ROOF_PALETTES[roof_color]
        b_st_n = g.b(f"{pal['stair']}[facing=north]")
        b_st_s = g.b(f"{pal['stair']}[facing=south]")
        b_st_e = g.b(f"{pal['stair']}[facing=east]")
        b_st_w = g.b(f"{pal['stair']}[facing=west]")
        b_trim = g.b(pal["trim"])
        # Lower eave skirt around perimeter
        for step_e in range(3):
            ey = y_eave - 1 - step_e
            g.fill(x0 - 1 - step_e, ey, z0 - 1 - step_e, x1 + 1 + step_e, ey, z0 - 1 - step_e, b_trim if step_e == 2 else b_st_s)
            g.fill(x0 - 1 - step_e, ey, z1 + 1 + step_e, x1 + 1 + step_e, ey, z1 + 1 + step_e, b_trim if step_e == 2 else b_st_n)
            g.fill(x0 - 1 - step_e, ey, z0 - 1 - step_e, x0 - 1 - step_e, ey, z1 + 1 + step_e, b_trim if step_e == 2 else b_st_e)
            g.fill(x1 + 1 + step_e, ey, z0 - 1 - step_e, x1 + 1 + step_e, ey, z1 + 1 + step_e, b_trim if step_e == 2 else b_st_w)
        # Upper clerestory drum recessed inward 2 blocks
        ux0, ux1 = x0 + 2, x1 - 2
        uz0, uz1 = z0 + 2, z1 - 2
        g.fill_hollow_box(ux0, y_eave, uz0, ux1, y_eave + 3, uz1, b_wall)
        g.fill_hollow_box(ux0, y_eave + 2, uz0, ux1, y_eave + 2, uz1, b_frieze1)
        g.fill_hollow_box(ux0, y_eave + 3, uz0, ux1, y_eave + 3, uz1, b_frieze2)
        g.fill(ux0 + 1, y_eave, uz0 + 1, ux1 - 1, y_eave + 3, uz1 - 1, "air")
        x0, x1, z0, z1 = ux0, ux1, uz0, uz1
        y_eave += 4

    # 3. Exposed Painted Beams & Octagonal Golden Caisson Ceiling inside top floor!
    build_caisson_ceiling(
        g, cx, cz, y_eave - 1,
        (x1 - x0) // 2, (z1 - z0) // 2,
        imperial_gold=(wall_style == "imperial_red"),
    )

    # 4. Sweeping Concave Chinese Glazed Roof!
    apex_y = build_chinese_roof(
        g, x0, z0, x1, z1, y_eave,
        style=roof_style,
        color=roof_color,
        overhang=3,
        ridge_axis=ridge_axis,
    )

    # 5. Authentic Golden Chinese Imperial Plaque (匾额) via text_display right over front doorway!
    if plaque_text:
        bg_plaque = -535551404 if wall_style == "imperial_red" else -535556844  # deep imperial blue / black
        py_plq = y_floor + wall_h - 1.5
        if front_side == "south":
            g.add_text_display(cx + 0.5, py_plq, cz + half_d + 2.08, 0.0, plaque_text, "#FFD700", True, 3.2, 3.2, background=bg_plaque)
        elif front_side == "north":
            g.add_text_display(cx + 0.5, py_plq, cz - half_d - 1.08, 180.0, plaque_text, "#FFD700", True, 3.2, 3.2, background=bg_plaque)
        elif front_side == "east":
            g.add_text_display(cx + half_w + 2.08, py_plq, cz + 0.5, -90.0, plaque_text, "#FFD700", True, 3.2, 3.2, background=bg_plaque)
        elif front_side == "west":
            g.add_text_display(cx - half_w - 1.08, py_plq, cz + 0.5, 90.0, plaque_text, "#FFD700", True, 3.2, 3.2, background=bg_plaque)

    return {
        "x0": cx - half_w + 1,
        "x1": cx + half_w - 1,
        "z0": cz - half_d + 1,
        "z1": cz + half_d - 1,
        "cx": cx,
        "cz": cz,
        "y_floor": y_floor,
        "y_floor2": y_floor2 if two_story else y_floor,
        "y_ceil": y_eave - 1,
        "apex_y": apex_y,
    }


# ==================== BESPOKE WALKABLE INTERIOR FURNISHING MODULES ====================

def furnish_imperial_throne_banquet_hall(g: WorldGrid, info: Dict[str, int], facing: str = "south") -> None:
    """
    Furnish a royal imperial throne & state-banquet hall (e.g. 涵元殿 / 勤政殿):
    - Crimson & gold imperial carpet runner
    - 3-step carved dais + 5-panel gilded folding screen (五扇金漆屏风)
    - Rosewood imperial throne + flanking porcelain vases (decorated_pot) & incense braziers
    - Symmetrical imperial lacquer banquet/council tables + chairs + gilded standing palace lamps!
    """
    cx, cz, y = info["cx"], info["cz"], info["y_floor"] + 1
    x0, x1, z0, z1 = info["x0"], info["x1"], info["z0"], info["z1"]

    # Red-and-gold imperial carpet runner down center axis
    g.fill(cx - 2, y, z0 + 2, cx + 2, y, z1 - 1, "red_carpet")
    for z in range(z0 + 2, z1):
        g.set_block(cx - 2, y, z, "yellow_carpet")
        g.set_block(cx + 2, y, z, "yellow_carpet")

    # Raised 1-block wooden dais at rear end (north if facing south, else south)
    dz = z0 + 3 if facing == "south" else z1 - 3
    back_z = z0 + 1 if facing == "south" else z1 - 1
    step_dir = 1 if facing == "south" else -1
    g.fill(cx - 5, y, min(dz, back_z), cx + 5, y, max(dz, back_z), "dark_oak_planks")
    g.fill(cx - 4, y + 1, min(dz, back_z), cx + 4, y + 1, max(dz, back_z), "yellow_carpet")

    # Five-panel Golden Folding Screen (五扇金漆屏风!) behind throne
    for ox in range(-4, 5):
        h_scr = 4 if abs(ox) <= 1 else (3 if abs(ox) <= 3 else 2)
        for dy in range(1, h_scr + 1):
            g.set_block(cx + ox, y + dy, back_z, "gold_block" if (ox + dy) % 2 == 0 else "yellow_concrete")
        g.set_block(cx + ox, y + h_scr + 1, back_z, "dark_oak_slab[type=bottom]")

    # Imperial Throne Chair on dais
    tz = back_z + step_dir
    g.set_block(cx, y + 1, tz, f"dark_oak_stairs[facing={'north' if facing == 'south' else 'south'}]")
    g.set_block(cx - 1, y + 1, tz, "gold_block")
    g.set_block(cx + 1, y + 1, tz, "gold_block")
    # Desk / 御案 in front of throne
    g.fill(cx - 2, y + 1, tz + step_dir, cx + 2, y + 1, tz + step_dir, "dark_oak_slab[type=top]")
    g.set_block(cx, y + 2, tz + step_dir, "flower_pot")

    # Flanking Porcelain Vases (decorated_pot) & Standing Palace Lanterns on dais corners!
    for fx in (cx - 4, cx + 4):
        g.set_block(fx, y + 1, dz, "decorated_pot")
        g.set_block(fx, y + 1, dz + step_dir * 2, "gold_block")
        g.set_block(fx, y + 2, dz + step_dir * 2, "oak_fence")
        g.set_block(fx, y + 3, dz + step_dir * 2, "ochre_froglight")

    # Symmetrical Imperial State Banquet / Council Side Tables & Chairs
    for side_x in (x0 + 3, x1 - 3):
        if abs(side_x - cx) >= 5:
            g.fill(side_x, y, z0 + 4, side_x, y, z1 - 3, "dark_oak_planks")
            g.fill(side_x, y + 1, z0 + 4, side_x, y + 1, z1 - 3, "white_carpet")
            chair_x = side_x - 1 if side_x > cx else side_x + 1
            ch_face = "east" if side_x > cx else "west"
            for zc in range(z0 + 5, z1 - 3, 2):
                g.set_block(chair_x, y, zc, f"crimson_stairs[facing={ch_face}]")
                if zc % 4 == 1:
                    g.set_block(side_x, y + 1, zc, "potted_white_tulip")


def furnish_diplomatic_reception_hall(g: WorldGrid, info: Dict[str, int], facing: str = "east") -> None:
    """
    Furnish Ziguangge (紫光阁) 1F State Diplomatic Reception Hall + 2F Imperial Portrait Gallery.
    Supports authentic East-facing layout (facing Zhonghai Lake, with landscape screen along West wall!)
    as well as South-facing layout.
    """
    cx, cz, y1 = info["cx"], info["cz"], info["y_floor"] + 1
    x0, x1, z0, z1 = info["x0"], info["x1"], info["z0"], info["z1"]

    if facing == "east":
        # Authentic East-facing Ziguangge: 41m N-S x 21m E-W!
        g.fill(cx - 5, y1, cz - 9, cx + 5, y1, cz + 9, "red_carpet")
        for oz in range(-9, 10):
            g.set_block(cx - 5, y1, cz + oz, "yellow_carpet")
            g.set_block(cx + 5, y1, cz + oz, "yellow_carpet")
        # Monumental Emerald-Gold Landscape Painting Screen (青绿山水巨幅屏风) along WEST interior wall!
        sc_x = x0 + 2
        g.fill(sc_x, y1, cz - 8, sc_x, y1 + 4, cz + 8, "smooth_quartz")
        g.fill_hollow_box(sc_x, y1, cz - 8, sc_x, y1 + 4, cz + 8, "dark_oak_planks")
        for oz in range(-7, 8):
            peak = int(round(1.5 + 1.8 * abs(math.sin(oz * 0.52))))
            for dy in range(1, min(4, peak + 1)):
                g.set_block(sc_x, y1 + dy, cz + oz, "emerald_block" if dy == 1 else "cyan_concrete")
            if oz in (-5, 0, 5):
                g.set_block(sc_x, y1 + 3, cz + oz, "gold_block")
        # Symmetrical Diplomatic Reception Armchairs in front of screen facing East toward Zhonghai!
        for az in (-2, 2):
            g.set_block(sc_x + 2, y1, cz + az, "spruce_stairs[facing=west]")
        g.set_block(sc_x + 2, y1, cz, "dark_oak_slab[type=top]")
        g.set_block(sc_x + 2, y1 + 1, cz, "potted_red_tulip")
        for side in (-1, 1):
            ch_z = cz + side * 6
            face = "south" if side == -1 else "north"
            for ox in (-2, 0, 2, 4):
                g.set_block(cx + ox, y1, ch_z, f"spruce_stairs[facing={face}]")
                if ox in (-1, 1, 3):
                    g.set_block(cx + ox, y1, ch_z, "dark_oak_slab[type=top]")
            g.set_block(sc_x + 1, y1, cz + side * 9, "decorated_pot")
            g.set_block(sc_x + 1, y1 + 1, cz + side * 9, "azalea_leaves")
            g.set_block(x1 - 2, y1, cz + side * 9, "gold_block")
            g.set_block(x1 - 2, y1 + 1, cz + side * 9, "oak_fence")
            g.set_block(x1 - 2, y1 + 2, cz + side * 9, "ochre_froglight")
        # 2F Imperial Merit Portrait Gallery overlooking Zhonghai Lake!
        y2 = info["y_floor2"] + 1
        if y2 > y1:
            g.fill(cx - 4, y2, cz - 9, cx + 4, y2, cz + 9, "yellow_carpet")
            for oz in range(-9, 10):
                if oz % 3 == 0:
                    g.fill(x0 + 1, y2, cz + oz, x0 + 1, y2 + 3, cz + oz, "bookshelf")
                else:
                    g.set_block(x0 + 1, y2, cz + oz, "dark_oak_planks")
                    g.set_block(x0 + 1, y2 + 1, cz + oz, "decorated_pot" if oz % 2 == 0 else "potted_blue_orchid")
                    g.fill(x0 + 1, y2 + 2, cz + oz, x0 + 1, y2 + 3, cz + oz, "yellow_concrete")
            for dz_c in (-6, 0, 6):
                g.set_block(cx, y2, cz + dz_c, "dark_oak_planks")
                g.set_block(cx, y2 + 1, cz + dz_c, "glass")
                g.set_block(cx, y2 + 2, cz + dz_c, "dark_oak_slab[type=bottom]")
            for bz in (-7, -2, 2, 7):
                g.set_block(x1 - 2, y2, cz + bz, "dark_oak_slab[type=bottom]")
        return

    # Fallback South-facing layout
    g.fill(cx - 9, y1, cz - 5, cx + 9, y1, cz + 5, "red_carpet")
    for ox in range(-9, 10):
        g.set_block(cx + ox, y1, cz - 5, "yellow_carpet")
        g.set_block(cx + ox, y1, cz + 5, "yellow_carpet")

    # Monumental Emerald-Blue Landscape Screen Wall (青绿山水画屏风) along North interior wall!
    sc_z = z0 + 2
    g.fill(cx - 7, y1, sc_z, cx + 7, y1 + 4, sc_z, "smooth_quartz")
    g.fill_hollow_box(cx - 7, y1, sc_z, cx + 7, y1 + 4, sc_z, "dark_oak_planks")
    # Stylized emerald mountain peaks & golden clouds pixel art on screen!
    for ox in range(-6, 7):
        peak = int(round(1.5 + 1.8 * abs(math.sin(ox * 0.55))))
        for dy in range(1, min(4, peak + 1)):
            g.set_block(cx + ox, y1 + dy, sc_z, "emerald_block" if dy == 1 else "cyan_concrete")
        if ox in (-4, 0, 4):
            g.set_block(cx + ox, y1 + 3, sc_z, "gold_block")

    # Symmetrical Horseshoe Diplomatic Reception Armchairs & Tea Tables!
    # Main pair of hosts/guests armchairs in front of landscape screen
    for ax in (-2, 2):
        g.set_block(cx + ax, y1, sc_z + 2, "spruce_stairs[facing=north]")
    g.set_block(cx, y1, sc_z + 2, "dark_oak_slab[type=top]")
    g.set_block(cx, y1 + 1, sc_z + 2, "potted_red_tulip")

    # Flanking rows of diplomat chairs & side tables
    for side in (-1, 1):
        ch_x = cx + side * 6
        face = "east" if side == -1 else "west"
        for oz in (-2, 0, 2, 4):
            g.set_block(ch_x, y1, cz + oz, f"spruce_stairs[facing={face}]")
            if oz in (-1, 1, 3):
                g.set_block(ch_x, y1, cz + oz, "dark_oak_slab[type=top]")
        # Tall potted bamboo/azalea evergreens flanking screen
        g.set_block(cx + side * 8, y1, sc_z + 1, "decorated_pot")
        g.set_block(cx + side * 8, y1 + 1, sc_z + 1, "azalea_leaves")
        g.set_block(cx + side * 8, y1, z1 - 2, "gold_block")
        g.set_block(cx + side * 8, y1 + 1, z1 - 2, "oak_fence")
        g.set_block(cx + side * 8, y1 + 2, z1 - 2, "ochre_froglight")

    # 2F Historic Imperial Merit Portrait & Artifact Gallery (清代功臣像与珍品阁)
    y2 = info["y_floor2"] + 1
    if y2 > y1:
        g.fill(cx - 8, y2, cz - 4, cx + 8, y2, cz + 4, "yellow_carpet")
        # Rosewood antique bookshelves & gilded portrait alcoves along north wall
        for ox in range(-8, 9):
            if ox % 3 == 0:
                g.fill(cx + ox, y2, z0 + 1, cx + ox, y2 + 3, z0 + 1, "bookshelf")
            else:
                g.set_block(cx + ox, y2, z0 + 1, "dark_oak_planks")
                g.set_block(cx + ox, y2 + 1, z0 + 1, "decorated_pot" if ox % 2 == 0 else "potted_blue_orchid")
                g.fill(cx + ox, y2 + 2, z0 + 1, cx + ox, y2 + 3, z0 + 1, "yellow_concrete")
        # Central glass artifact display cases
        for dx_c in (-5, 0, 5):
            g.set_block(cx + dx_c, y2, cz, "dark_oak_planks")
            g.set_block(cx + dx_c, y2 + 1, cz, "glass")
            g.set_block(cx + dx_c, y2 + 2, cz, "dark_oak_slab[type=bottom]")
        # South window viewing benches overlooking Zhonghai
        for bx in (-6, -2, 2, 6):
            g.set_block(cx + bx, y2, z1 - 2, "dark_oak_slab[type=bottom]")


def furnish_grand_auditorium(g: WorldGrid, info: Dict[str, int]) -> None:
    """
    Furnish Huairentang (怀仁堂 — 1952 Chinese Grand Assembly Hall):
    - Southern reception lobby & cloakroom
    - Stepped sloped auditorium seating (red velvet seats + wood writing ledges)
    - Grand Northern Proscenium Stage with crimson velvet curtains, wooden lectern,
      presidium long table, and 2F horseshoe auditorium balcony!
    """
    cx, cz, y1 = info["cx"], info["cz"], info["y_floor"] + 1
    x0, x1, z0, z1 = info["x0"], info["x1"], info["z0"], info["z1"]

    # 1. Grand Raised Proscenium Stage at North end (z0+1..z0+9)
    st_z1 = z0 + 9
    g.fill(x0 + 2, y1, z0 + 1, x1 - 2, y1 + 1, st_z1, "spruce_planks")
    # Heavy Crimson Velvet Stage Curtains framing proscenium!
    for x in range(x0 + 2, x1 - 1):
        if abs(x - cx) > 9:
            g.fill(x, y1 + 2, st_z1, x, y1 + 9, st_z1, "red_wool")
        else:
            g.fill(x, y1 + 8, st_z1, x, y1 + 9, st_z1, "red_wool")
            g.set_block(x, y1 + 7, st_z1, "gold_block")
    # Stage backdrop screen with golden emblem
    g.fill(cx - 10, y1 + 2, z0 + 2, cx + 10, y1 + 8, z0 + 2, "red_terracotta")
    g.fill(cx - 2, y1 + 5, z0 + 2, cx + 2, y1 + 7, z0 + 2, "gold_block")
    # Presidium Conference Table on stage & central wooden speaker podium (lectern!)
    g.fill(cx - 7, y1 + 2, z0 + 5, cx + 7, y1 + 2, z0 + 5, "dark_oak_planks")
    g.fill(cx - 7, y1 + 3, z0 + 5, cx + 7, y1 + 3, z0 + 5, "white_carpet")
    for px in range(cx - 6, cx + 7, 2):
        g.set_block(px, y1 + 2, z0 + 4, "crimson_stairs[facing=south]")
    g.set_block(cx, y1 + 2, st_z1 - 1, "lectern[facing=south]")
    # Stage footlights
    for lx in range(cx - 8, cx + 9, 4):
        g.set_block(lx, y1 + 1, st_z1, "ochre_froglight")

    # 2. Sloped Main Auditorium Seating Rows (z = st_z1+3 .. z1-8) with central & side aisles!
    row_idx = 0
    for z in range(st_z1 + 3, z1 - 7, 2):
        elev = row_idx // 4
        if elev > 0:
            g.fill(x0 + 3, y1, z, x1 - 3, y1 + elev - 1, z + 1, "spruce_planks")
        for x in range(x0 + 4, x1 - 3):
            # Central aisle & two side aisles
            if abs(x - cx) <= 1 or abs(x - cx) == 10:
                g.set_block(x, y1 + elev, z, "red_carpet")
                g.set_block(x, y1 + elev, z + 1, "red_carpet")
            else:
                g.set_block(x, y1 + elev, z, "crimson_stairs[facing=south]")
        row_idx += 1

    # 3. Southern Ceremonial Lobby & Lounge (z1-6..z1-1)
    g.fill(x0 + 2, y1, z1 - 6, x1 - 2, y1, z1 - 1, "red_carpet")
    for lx in (cx - 10, cx - 5, cx + 5, cx + 10):
        g.set_block(lx, y1, z1 - 5, "decorated_pot")
        g.set_block(lx, y1 + 1, z1 - 5, "potted_azalea_bush")

    # 4. 2F Horseshoe Balcony overlooking the Stage!
    y2 = info["y_floor2"] + 1
    if y2 > y1:
        # Carve open double-height auditorium air above stage and front seating!
        g.fill(x0 + 5, info["y_floor2"], z0 + 1, x1 - 5, info["y_floor2"], z1 - 8, "air")
        # Balcony railings facing the stage
        g.fill(x0 + 5, y2, z1 - 8, x1 - 5, y2, z1 - 8, "dark_oak_fence")
        g.fill(x0 + 5, y2, z0 + 10, x0 + 5, y2, z1 - 8, "dark_oak_fence")
        g.fill(x1 - 5, y2, z0 + 10, x1 - 5, y2, z1 - 8, "dark_oak_fence")
        # Balcony seating rows
        for z in range(z1 - 6, z1 - 1, 2):
            for x in range(x0 + 6, x1 - 5):
                if abs(x - cx) > 1:
                    g.set_block(x, y2, z, "crimson_stairs[facing=south]")


def furnish_scholar_study_and_council(g: WorldGrid, info: Dict[str, int], mode: str = "study") -> None:
    """
    Furnish historic Zhongnanhai studies & council halls (丰泽园颐年堂, 菊香书屋, 西花厅, 补桐书屋):
    - mode == 'council': Grand dark-wood oval conference table + armchairs + bookcases + maps/screens
    - mode == 'study'  : Floor-to-ceiling bookshelves, large writing desk with lamp & lectern,
                         classic wooden bed & tea corner, modest dignified scholar aesthetic!
    - mode == 'dance'  : Chun'ouzhai (春耦斋) polished wood parquet floor, lounge chairs & music alcove!
    """
    cx, cz, y = info["cx"], info["cz"], info["y_floor"] + 1
    x0, x1, z0, z1 = info["x0"], info["x1"], info["z0"], info["z1"]

    if mode == "council":
        # Grand Council Conference Hall (颐年堂)
        g.fill(cx - 6, y, cz - 3, cx + 6, y, cz + 3, "red_carpet")
        # Long dark-wood conference table
        g.fill(cx - 5, y, cz - 1, cx + 5, y, cz + 1, "dark_oak_planks")
        g.fill(cx - 4, y + 1, cz, cx + 4, y + 1, cz, "green_carpet")
        g.set_block(cx, y + 1, cz, "potted_white_tulip")
        g.set_block(cx - 3, y + 1, cz, "flower_pot")
        g.set_block(cx + 3, y + 1, cz, "flower_pot")
        # Surrounding conference armchairs
        for ox in range(-4, 5, 2):
            g.set_block(cx + ox, y, cz - 2, "spruce_stairs[facing=south]")
            g.set_block(cx + ox, y, cz + 2, "spruce_stairs[facing=north]")
        g.set_block(cx - 6, y, cz, "spruce_stairs[facing=east]")
        g.set_block(cx + 6, y, cz, "spruce_stairs[facing=west]")
        # Floor-to-ceiling bookshelves & wall lamps along perimeter
        for x in range(x0 + 2, x1 - 1, 2):
            if abs(x - cx) > 2:
                g.fill(x, y, z0 + 1, x, y + 3, z0 + 1, "bookshelf")
        for corner_x in (x0 + 2, x1 - 2):
            g.set_block(corner_x, y, z0 + 2, "decorated_pot")
            g.set_block(corner_x, y, z1 - 2, "oak_fence")
            g.set_block(corner_x, y + 1, z1 - 2, "ochre_froglight")

    elif mode == "study":
        # Classic Scholar Study & Living Quarters (菊香书屋 / 西花厅 / 补桐书屋)
        # Wooden partition dividers creating Study (West), Central Reception Hall, Bedroom (East)
        if (x1 - x0) >= 16:
            p_west = cx - 4
            p_east = cx + 4
            for pz in range(z0 + 1, z1):
                if abs(pz - cz) > 1:
                    g.fill(p_west, y, pz, p_west, y + 4, pz, "dark_oak_planks")
                    g.fill(p_east, y, pz, p_east, y + 4, pz, "dark_oak_planks")
            # West Room: Scholar's Library & Study Desk!
            g.fill(x0 + 1, y, z0 + 1, p_west - 1, y + 3, z0 + 1, "bookshelf")
            g.fill(x0 + 1, y, z0 + 2, x0 + 1, y + 3, z1 - 2, "bookshelf")
            dx_s = (x0 + p_west) // 2
            g.fill(dx_s - 1, y, cz, dx_s + 1, y, cz, "dark_oak_slab[type=top]")
            g.set_block(dx_s, y + 1, cz, "lantern")
            g.set_block(dx_s - 1, y + 1, cz, "lectern[facing=south]")
            g.set_block(dx_s, y, cz - 1, "spruce_stairs[facing=south]")
            # East Room: Dignified Classic Bedroom + Reading Bed & Lamp!
            ex_b = (p_east + x1) // 2
            g.fill(ex_b - 1, y, z0 + 2, ex_b + 1, y, z0 + 4, "dark_oak_planks")
            g.fill(ex_b - 1, y + 1, z0 + 2, ex_b + 1, y + 1, z0 + 3, "white_carpet")
            g.fill(ex_b - 1, y + 1, z0 + 4, ex_b + 1, y + 1, z0 + 4, "red_carpet")
            g.fill(x1 - 1, y, z0 + 2, x1 - 1, y + 3, z1 - 2, "bookshelf")
            g.set_block(ex_b + 2, y, z0 + 2, "oak_fence")
            g.set_block(ex_b + 2, y + 1, z0 + 2, "lantern")

        # Central Reception Room: Wooden Screen, Tea Table & Armchairs
        g.fill(cx - 2, y, cz - 2, cx + 2, y, cz + 2, "red_carpet")
        g.fill(cx - 2, y, z0 + 1, cx + 2, y + 3, z0 + 1, "bookshelf")
        g.set_block(cx, y, cz, "dark_oak_slab[type=top]")
        g.set_block(cx, y + 1, cz, "potted_cherry_sapling")
        g.set_block(cx - 2, y, cz, "spruce_stairs[facing=east]")
        g.set_block(cx + 2, y, cz, "spruce_stairs[facing=west]")

    elif mode == "dance":
        # Chun'ouzhai (春耦斋) Waxed Parquet Wooden Floor, Orchestra Alcove & Tea Lounge
        for z in range(z0 + 1, z1):
            for x in range(x0 + 1, x1):
                g.set_block(x, y - 1, z, "birch_planks" if ((x + z) % 2 == 0) else "oak_planks")
        # Perimeter tea lounge chairs & side tables
        for side_x in (x0 + 2, x1 - 2):
            face = "east" if side_x == x0 + 2 else "west"
            for z in range(z0 + 2, z1 - 1, 3):
                g.set_block(side_x, y, z, f"spruce_stairs[facing={face}]")
                g.set_block(side_x, y, z + 1, "dark_oak_slab[type=top]")
                if z % 6 == 2:
                    g.set_block(side_x, y + 1, z + 1, "lantern")
        # North music alcove (jukebox / note_blocks / crimson backdrop)
        g.fill(cx - 3, y, z0 + 1, cx + 3, y, z0 + 2, "red_carpet")
        g.set_block(cx, y, z0 + 1, "jukebox")
        g.set_block(cx - 2, y, z0 + 1, "note_block")
        g.set_block(cx + 2, y, z0 + 1, "note_block")


def furnish_buddhist_hall(g: WorldGrid, info: Dict[str, int], facing: str = "west") -> None:
    """
    Furnish Wanshan Hall (万善殿):
    - Elevated Lotus Marble Altar supporting Three Golden Buddha Statues (三世佛!)
    - Supports authentic West-facing layout (facing Zhonghai Lake, altar on East end!)
    """
    cx, cz, y = info["cx"], info["cz"], info["y_floor"] + 1
    x0, x1, z0, z1 = info["x0"], info["x1"], info["z0"], info["z1"]

    if facing == "west":
        ax = x1 - 3
        g.fill(ax - 1, y, cz - 7, ax + 1, y + 1, cz + 7, "smooth_quartz")
        g.fill(ax - 1, y + 1, cz - 7, ax - 1, y + 1, cz + 7, "gold_block")
        for bz, bh in [(cz - 5, 4), (cz, 5), (cz + 5, 4)]:
            g.fill(ax, y + 2, bz - 1, ax + 1, y + 2, bz + 1, "gold_block")
            g.fill(ax, y + 3, bz - 1, ax, y + 2 + bh - 1, bz + 1, "gold_block")
            g.set_block(ax, y + 2 + bh, bz, "ochre_froglight")
            g.set_block(ax + 1, y + 2 + bh, bz - 1, "yellow_stained_glass")
            g.set_block(ax + 1, y + 2 + bh, bz + 1, "yellow_stained_glass")
        g.fill(ax - 3, y, cz - 5, ax - 3, y, cz + 5, "crimson_planks")
        g.fill(ax - 3, y + 1, cz - 5, ax - 3, y + 1, cz + 5, "yellow_carpet")
        g.set_block(ax - 3, y + 1, cz, "cauldron")
        g.set_block(ax - 3, y + 1, cz - 3, "lantern")
        g.set_block(ax - 3, y + 1, cz + 3, "lantern")
        g.set_block(ax - 3, y + 1, cz - 5, "decorated_pot")
        g.set_block(ax - 3, y + 1, cz + 5, "decorated_pot")
        g.fill(x0 + 2, y, cz - 4, ax - 5, y, cz + 4, "red_carpet")
        for pz in (-3, 0, 3):
            g.set_block(ax - 6, y, cz + pz, "yellow_carpet")
        return

    # Fallback South-facing layout
    az = z0 + 3
    g.fill(cx - 7, y, az - 1, cx + 7, y + 1, az + 1, "smooth_quartz")
    g.fill(cx - 7, y + 1, az + 1, cx + 7, y + 1, az + 1, "gold_block")
    # Three Golden Buddha Statues (三世佛) on lotus pedestals!
    for bx, bh in [(cx - 5, 4), (cx, 5), (cx + 5, 4)]:
        g.fill(bx - 1, y + 2, az - 1, bx + 1, y + 2, az, "gold_block")
        g.fill(bx - 1, y + 3, az, bx + 1, y + 2 + bh - 1, az, "gold_block")
        g.set_block(bx, y + 2 + bh, az, "ochre_froglight")  # Glowing gilded halo crown!
        g.set_block(bx - 1, y + 2 + bh, az - 1, "yellow_stained_glass")
        g.set_block(bx + 1, y + 2 + bh, az - 1, "yellow_stained_glass")
    # Incense Offering Table & Golden Candlesticks in front
    g.fill(cx - 5, y, az + 3, cx + 5, y, az + 3, "crimson_planks")
    g.fill(cx - 5, y + 1, az + 3, cx + 5, y + 1, az + 3, "yellow_carpet")
    g.set_block(cx, y + 1, az + 3, "cauldron")  # Imperial incense burner
    g.set_block(cx - 3, y + 1, az + 3, "lantern")
    g.set_block(cx + 3, y + 1, az + 3, "lantern")
    g.set_block(cx - 5, y + 1, az + 3, "decorated_pot")
    g.set_block(cx + 5, y + 1, az + 3, "decorated_pot")
    # Prayer kneeling cushions (蒲团) on red carpet
    g.fill(cx - 4, y, az + 5, cx + 4, y, z1 - 2, "red_carpet")
    for px in (-3, 0, 3):
        g.set_block(cx + px, y, az + 6, "yellow_carpet")


def build_covered_corridor(
    g: WorldGrid,
    x0: int,
    z0: int,
    x1: int,
    z1: int,
    y_floor: int,
    roof_color: str = "grey",
    red_pillars: bool = True,
) -> None:
    """
    Build a walkable traditional Chinese Covered Garden Corridor (游廊 / 抄手游廊)
    with stone paving, wooden bench railings (美人靠), scarlet pillars, painted frieze,
    hanging lanterns, and pitched curved tile roof!
    """
    pal = ROOF_PALETTES[roof_color]
    b_col = g.b("red_terracotta" if red_pillars else "dark_oak_log")
    b_solid = g.b(pal["solid"])
    b_ridge = g.b(pal["ridge"])

    if abs(x1 - x0) >= abs(z1 - z0):
        # East-West corridor centered on z = (z0+z1)//2, width 3 (z-1..z+1)
        cz = (z0 + z1) // 2
        xa, xb = min(x0, x1), max(x0, x1)
        g.fill(xa, y_floor, cz - 1, xb, y_floor, cz + 1, "smooth_stone")
        g.fill(xa, y_floor + 1, cz - 1, xb, y_floor + 4, cz + 1, "air")
        for x in range(xa, xb + 1):
            is_post = (x == xa or x == xb or (x - xa) % 4 == 0)
            if is_post:
                g.fill(x, y_floor + 1, cz - 1, x, y_floor + 3, cz - 1, b_col)
                g.fill(x, y_floor + 1, cz + 1, x, y_floor + 3, cz + 1, b_col)
            else:
                # Wooden resting rail (美人靠)
                g.set_block(x, y_floor + 1, cz - 1, "spruce_slab[type=bottom]")
                g.set_block(x, y_floor + 1, cz + 1, "spruce_slab[type=bottom]")
            if (x - xa) % 8 == 2:
                g.set_block(x, y_floor + 3, cz, "lantern[hanging=true]")
        # Pitched tiled corridor roof
        g.fill(xa, y_floor + 4, cz - 2, xb, y_floor + 4, cz - 2, f"{pal['stair']}[facing=south]")
        g.fill(xa, y_floor + 4, cz + 2, xb, y_floor + 4, cz + 2, f"{pal['stair']}[facing=north]")
        g.fill(xa, y_floor + 4, cz - 1, xb, y_floor + 4, cz + 1, b_solid)
        g.fill(xa, y_floor + 5, cz, xb, y_floor + 5, cz, b_ridge)
    else:
        # North-South corridor centered on x = (x0+x1)//2
        cx = (x0 + x1) // 2
        za, zb = min(z0, z1), max(z0, z1)
        g.fill(cx - 1, y_floor, za, cx + 1, y_floor, zb, "smooth_stone")
        g.fill(cx - 1, y_floor + 1, za, cx + 1, y_floor + 4, zb, "air")
        for z in range(za, zb + 1):
            is_post = (z == za or z == zb or (z - za) % 4 == 0)
            if is_post:
                g.fill(cx - 1, y_floor + 1, z, cx - 1, y_floor + 3, z, b_col)
                g.fill(cx + 1, y_floor + 1, z, cx + 1, y_floor + 3, z, b_col)
            else:
                g.set_block(cx - 1, y_floor + 1, z, "spruce_slab[type=bottom]")
                g.set_block(cx + 1, y_floor + 1, z, "spruce_slab[type=bottom]")
            if (z - za) % 8 == 2:
                g.set_block(cx, y_floor + 3, z, "lantern[hanging=true]")
        g.fill(cx - 2, y_floor + 4, za, cx - 2, y_floor + 4, zb, f"{pal['stair']}[facing=east]")
        g.fill(cx + 2, y_floor + 4, za, cx + 2, y_floor + 4, zb, f"{pal['stair']}[facing=west]")
        g.fill(cx - 1, y_floor + 4, za, cx + 1, y_floor + 4, zb, b_solid)
        g.fill(cx, y_floor + 5, za, cx, y_floor + 5, zb, b_ridge)
