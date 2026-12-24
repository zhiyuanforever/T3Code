"""
Lujiazui Waterfront & Financial District Landmarks (17 Distinct Authentic Buildings):
1. 上海国金中心 IFC 双子塔 + 国金商场 + Apple Store 玻璃圆柱入口
2. 震旦国际大楼 (Aurora Plaza — golden facade + waterfront glowing LED display!)
3. 花旗集团大厦 (Citigroup Tower — blue-silver tower + giant waterfront LED display!)
4. 浦东香格里拉大酒店 (Pudong Shangri-La River Wing & Grand Tower)
5. 正大广场 (Super Brand Mall — curved glass retail complex + skylights)
6. 上海国际会议中心 (Shanghai Int'l Convention Center — twin giant glazed Earth spheres!)
7. 上海海洋水族馆 (Shanghai Ocean Aquarium — twin blue glass pyramids!)
8. 中银大厦 (Bank of China Tower — iconic 45° slanted wedge rooftop!)
9. 交银金融大厦 (Bank of Communications — twin staggered slabs + suspended skybridge!)
10. 上海银行大厦 (Bank of Shanghai HQ — iconic Kenzo Tange hollow top sky-portal!)
11. 时代金融中心 (One Lujiazui — sculptural elliptical glass tower!)
12. 未来资产大厦 (Mirae Asset Tower — chevron crystalline blue tower!)
13. 金融城高楼群 (HSBC / Ping An / Standard Chartered / BEA / Taiping / Merchants Towers!)
"""

from __future__ import annotations

import math
from typing import Tuple

import numpy as np

from terrain_urban import SIDEWALK_Y
from world_grid import WorldGrid


def _build_faceted_ifc_tower(g: WorldGrid, cx: int, cz: int, base_y: int, height: int, slope_dir: int = 1) -> None:
    """
    Build one of the twin diamond-faceted crystalline IFC Towers (上海国金中心双子塔)
    with beveled corners, bright quartz/limestone structural ribs, ice-blue glass,
    and an iconic slanted-wedge glowing crystal crown!
    """
    b_quartz = g.b("smooth_quartz")
    b_white = g.b("white_concrete")
    b_glass = g.b("light_blue_stained_glass")
    b_cyan = g.b("cyan_stained_glass")
    b_sea = g.b("sea_lantern")
    b_ochre = g.b("ochre_froglight")
    b_silver = g.b("light_gray_concrete")
    b_air = g.b("air")

    r = 11
    for dy in range(height + 1):
        y = base_y + dy
        t = dy / float(height)
        # Crown slopes dramatically over top 14%
        crown_h = int(height * 0.14)
        in_crown = dy > height - crown_h

        for oz in range(-r, r + 1):
            for ox in range(-r, r + 1):
                ax, az = abs(ox), abs(oz)
                # Diamond-chamfered octagon plan (bevel = 4 blocks on each corner)
                if ax + az > 2 * r - 4:
                    continue
                if in_crown:
                    # Slanted diagonal crystalline wedge cut
                    ct = (dy - (height - crown_h)) / float(crown_h)
                    proj = (ox * slope_dir + oz * 0.5) / (r * 1.5)  # -1..+1
                    if ct > 0.55 + 0.50 * proj:
                        continue
                is_edge = (ax == r) or (az == r) or (ax + az == 2 * r - 4)
                is_corner_rib = (ax + az >= 2 * r - 5) and (ax == r - 4 or az == r - 4 or ax == r or az == r)

                if is_edge:
                    if in_crown and (dy > height - crown_h + 2):
                        # Glowing illuminated crystalline crown!
                        is_rim = ((dy - (height - crown_h)) / float(crown_h)) > 0.45 + 0.50 * ((ox * slope_dir + oz * 0.5) / (r * 1.5))
                        if is_rim:
                            g.set_block(cx + ox, y, cz + oz, b_sea)
                        else:
                            g.set_block(cx + ox, y, cz + oz, b_white if (ox + oz) % 3 == 0 else b_cyan)
                    elif dy % 4 == 0:
                        g.set_block(cx + ox, y, cz + oz, b_quartz)
                    elif is_corner_rib or ((ox % 4 == 0) and az == r) or ((oz % 4 == 0) and ax == r):
                        g.set_block(cx + ox, y, cz + oz, b_white)
                    elif ((ox * 3 + oz * 5 + (dy // 4) * 7) % 17 == 0):
                        g.set_block(cx + ox, y, cz + oz, b_ochre)
                    else:
                        g.set_block(cx + ox, y, cz + oz, b_glass if (ox + oz + dy) % 3 != 0 else b_cyan)
                else:
                    if dy % 4 == 0:
                        g.set_block(cx + ox, y, cz + oz, b_silver)
                        if (ax >= r - 2 or az >= r - 2) and (ox + oz + dy) % 4 == 0:
                            g.set_block(cx + ox, y, cz + oz, b_ochre)
                    else:
                        g.set_block(cx + ox, y, cz + oz, b_air)


def build_ifc_complex(g: WorldGrid) -> None:
    """
    Build Shanghai IFC Mall + Twin Diamond Towers (上海国金中心) +
    Iconic Sunken Plaza & Apple Store Cylindrical Glass Pavilion!
    """
    print("  [District] Building Shanghai IFC Twin Towers, Mall & Apple Store Cylinder...")
    y0 = SIDEWALK_Y

    # 1. Luxury Limestone & Glass IFC Mall Podium (X = -4..66, Z = 54..122, height 18)
    g.fill(-6, y0, 50, 68, y0, 124, "polished_andesite")
    g.fill(-4, y0, 54, 66, y0, 122, "smooth_quartz")
    for dy in range(1, 18):
        y = y0 + dy
        blk = "smooth_quartz" if dy in (1, 6, 12, 17) else "light_blue_stained_glass"
        g.fill_hollow_box(-4, y, 54, 66, y, 122, blk)
        # Warm glowing luxury boutique facade bays on ground & 2nd floor
        if dy in (2, 3, 4, 8, 9, 10):
            for x in range(0, 64, 6):
                g.set_block(x, y, 54, "smooth_quartz")
                g.set_block(x, y, 122, "smooth_quartz")
                g.set_block(x + 2, y, 55, "ochre_froglight")
    # Podium landscaped rooftop terrace & huge glass mall skylight
    g.fill(-4, y0 + 18, 54, 66, y0 + 18, 122, "smooth_quartz")
    g.fill(10, y0 + 18, 72, 48, y0 + 18, 104, "white_stained_glass")
    g.fill(4, y0 + 18, 102, 24, y0 + 18, 118, "grass_block")
    g.fill(42, y0 + 18, 58, 62, y0 + 18, 76, "grass_block")

    # 2. Iconic Shanghai IFC Apple Store Cylindrical Glass Pavilion at (-14, 46)!
    acx, acz = -14, 46
    # Sunken circular marble plaza around the glass cylinder (Y = -44..-39)
    g.draw_cylinder(acx, acz, y0 - 6, y0, 11.5, "smooth_quartz")
    g.draw_cylinder(acx, acz, y0 - 5, y0, 10.0, "air")
    # Underground Apple Store glowing white showroom below the glass cylinder (Y = -46..-40)
    g.draw_cylinder(acx, acz, y0 - 7, y0 - 7, 11.0, "smooth_quartz")
    g.draw_cylinder(acx, acz, y0 - 6, y0 - 6, 10.5, "light_gray_concrete")
    # Sunken amphitheater steps descending around outer edge
    for step in range(6):
        g.draw_cylinder(acx, acz, y0 - 5 + step, y0 - 5 + step, 10.8, "smooth_quartz", r_inner=9.9 - step * 0.22)
    # Crystal-clear cylindrical glass pavilion rising from sunken floor up 12 blocks above ground!
    g.draw_cylinder(acx, acz, y0 - 5, y0 + 12, 7.2, "glass", r_inner=6.3)
    g.draw_cylinder(acx, acz, y0 - 5, y0 + 11, 6.1, "air")
    # Gleaming brushed-aluminum top ring & floating illuminated skylight ceiling
    g.draw_cylinder(acx, acz, y0 + 12, y0 + 12, 7.4, "iron_block", r_inner=6.0)
    g.draw_cylinder(acx, acz, y0 + 12, y0 + 12, 5.9, "white_stained_glass")
    g.draw_cylinder(acx, acz, y0 + 11, y0 + 11, 4.9, "sea_lantern", r_inner=3.8)
    # Iconic Spiral Glass Staircase inside the Apple cylinder!
    for i in range(42):
        ang = i * 0.22
        sy = (y0 - 5) + int(i * 0.36)
        if sy > y0 + 9:
            break
        for r_st in (3.2, 4.2, 5.2):
            sx = int(round(acx + math.cos(ang) * r_st))
            sz = int(round(acz + math.sin(ang) * r_st))
            g.set_block(sx, sy, sz, "glass" if r_st > 3.8 else "smooth_quartz_slab[type=bottom]")
    # Glowing white Apple emblem accent column in core
    g.fill(acx, y0 - 5, acz, acx, y0 + 7, acz, "white_stained_glass")
    g.set_block(acx, y0 + 2, acz, "sea_lantern")
    # Ground-level glass entry opening facing north toward Mingzhu Ring skybridge
    g.fill(acx - 2, y0 + 1, acz - 8, acx + 2, y0 + 4, acz - 6, "air")

    # 3. IFC North Tower (260m -> H=132 total) at (18, 74) & South Tower (250m -> H=126 total) at (52, 106)
    _build_faceted_ifc_tower(g, 18, 74, y0 + 18, 114, slope_dir=1)
    _build_faceted_ifc_tower(g, 52, 106, y0 + 18, 108, slope_dir=-1)


def build_aurora_and_citigroup(g: WorldGrid) -> None:
    """
    Build the two world-famous illuminated waterfront LED skyscrapers facing the Bund:
    1. 震旦国际大楼 (Aurora Plaza, -90, 128, H=94) — Golden glass + iconic waterfront LED billboard!
    2. 花旗集团大厦 (Citigroup Tower, -84, 198, H=92) — Blue-silver tower + giant blue-cyan LED billboard!
    """
    print("  [District] Building Aurora Plaza (震旦) & Citigroup Tower (花旗) with waterfront LEDs...")
    y0 = SIDEWALK_Y

    # ---------------- 1. 震旦国际大楼 (Aurora Plaza at -90, 128, 28x22, H=94) ----------------
    cx, cz, rx, rz, h = -90, 128, 14, 11, 94
    g.fill(cx - rx - 2, y0, cz - rz - 2, cx + rx + 2, y0, cz + rz + 2, "smooth_sandstone")

    b_gold = g.b("gold_block")
    b_sand = g.b("smooth_sandstone")
    b_yg = g.b("yellow_stained_glass")
    b_og = g.b("orange_stained_glass")
    b_ochre = g.b("ochre_froglight")
    b_shroom = g.b("shroomlight")
    b_sea = g.b("sea_lantern")
    b_red = g.b("red_concrete")
    b_white = g.b("white_concrete")

    for dy in range(1, h + 1):
        y = y0 + dy
        # Subtle stepped golden temple crown over top 14 blocks
        shrink = 0
        if dy > h - 14:
            shrink = (dy - (h - 14)) // 4
        crx, crz = rx - shrink, rz - shrink

        for oz in range(-crz, crz + 1):
            for ox in range(-crx, crx + 1):
                is_edge = (abs(ox) == crx) or (abs(oz) == crz)
                if not is_edge:
                    if dy % 4 == 0:
                        g.set_block(cx + ox, y, cz + oz, "light_gray_concrete")
                    continue
                if dy > h - 14 and dy % 4 == 0:
                    g.set_block(cx + ox, y, cz + oz, b_ochre)
                elif dy % 4 == 0:
                    g.set_block(cx + ox, y, cz + oz, b_gold if dy > h - 22 else b_sand)
                elif (ox % 3 == 0 and abs(oz) == crz) or (oz % 3 == 0 and abs(ox) == crx):
                    g.set_block(cx + ox, y, cz + oz, b_sand)
                else:
                    g.set_block(cx + ox, y, cz + oz, b_yg if (ox + oz + dy) % 3 != 0 else b_og)

    # Golden illuminated temple roof cap
    g.fill(cx - (rx - 3), y0 + h + 1, cz - (rz - 3), cx + (rx - 3), y0 + h + 1, cz + (rz - 3), b_ochre)
    g.fill(cx - (rx - 5), y0 + h + 2, cz - (rz - 5), cx + (rx - 5), y0 + h + 3, cz + (rz - 5), b_gold)

    # Iconic Giant Waterfront LED Screen on Aurora's WEST face (x = cx - rx) facing Huangpu River & The Bund!
    # Displays vibrant golden-red glowing "I ♥ SH" pixel art!
    screen_x = cx - rx
    # Background bright deep-gold LED panel (dy = 22..72, oz = -9..+9)
    for dy in range(22, 72):
        for oz in range(-9, 10):
            # Subtle colorful animated gradient wave background
            wave = math.sin(dy * 0.16 + oz * 0.25)
            bg = b_shroom if wave > 0.3 else (b_ochre if wave > -0.3 else b_gold)
            g.set_block(screen_x, y0 + dy, cz + oz, bg)
    # Crisp glowing white-red pixel art: "I" + Heart ♥ + "SH" stacked vertically (classic Shanghai Aurora LED!)
    i_letter = [
        "...XXXXX...",
        ".....X.....",
        ".....X.....",
        ".....X.....",
        "...XXXXX...",
    ]
    for r_i, row in enumerate(i_letter):
        for c_i, ch in enumerate(row):
            if ch == "X":
                g.set_block(screen_x, y0 + 68 - r_i, cz - 5 + c_i, b_sea)
    heart = [
        "..XX...XX..",
        ".XXXX.XXXX.",
        "XXXXXXXXXXX",
        "XXXXXXXXXXX",
        ".XXXXXXXXX.",
        "..XXXXXXX..",
        "...XXXXX...",
        "....XXX....",
        ".....X.....",
    ]
    for r_i, row in enumerate(heart):
        for c_i, ch in enumerate(row):
            if ch == "X":
                g.set_block(screen_x, y0 + 57 - r_i, cz - 5 + c_i, b_red)
    sh_letters = [
        "XXXX..X...X",
        "X.....X...X",
        "XXXX..XXXXX",
        "...X..X...X",
        "XXXX..X...X",
    ]
    for r_i, row in enumerate(sh_letters):
        for c_i, ch in enumerate(row):
            if ch == "X":
                g.set_block(screen_x, y0 + 42 - r_i, cz - 5 + c_i, b_sea)
    # Crisp glowing border frame around screen
    for dy in range(21, 73):
        g.set_block(screen_x, y0 + dy, cz - 10, b_white)
        g.set_block(screen_x, y0 + dy, cz + 10, b_white)
    for oz in range(-10, 11):
        g.set_block(screen_x, y0 + 21, cz + oz, b_white)
        g.set_block(screen_x, y0 + 72, cz + oz, b_white)

    # ---------------- 2. 花旗集团大厦 (Citigroup Tower at -84, 198, 30x22, H=92) ----------------
    cx, cz, rx, rz, h = -84, 198, 15, 11, 92
    g.fill(cx - rx - 2, y0, cz - rz - 2, cx + rx + 2, y0, cz + rz + 2, "polished_andesite")

    b_blue_g = g.b("blue_stained_glass")
    b_cyan_g = g.b("cyan_stained_glass")
    b_lblue_g = g.b("light_blue_stained_glass")
    b_iron = g.b("iron_block")
    b_silver = g.b("light_gray_concrete")
    b_cyan_c = g.b("cyan_concrete")
    b_blue_c = g.b("blue_concrete")

    for dy in range(1, h + 1):
        y = y0 + dy
        crx = rx if dy < h - 10 else rx - ((dy - (h - 10)) // 3)
        crz = rz if dy < h - 10 else rz - ((dy - (h - 10)) // 4)
        for oz in range(-crz, crz + 1):
            for ox in range(-crx, crx + 1):
                is_edge = (abs(ox) == crx) or (abs(oz) == crz)
                if not is_edge:
                    if dy % 4 == 0:
                        g.set_block(cx + ox, y, cz + oz, b_silver)
                    continue
                if dy % 4 == 0:
                    g.set_block(cx + ox, y, cz + oz, b_iron)
                elif (ox % 3 == 0 and abs(oz) == crz) or (oz % 3 == 0 and abs(ox) == crx):
                    g.set_block(cx + ox, y, cz + oz, b_silver)
                else:
                    g.set_block(cx + ox, y, cz + oz, b_blue_g if (ox + dy) % 3 == 0 else b_lblue_g)

    # Rooftop twin spires & illuminated crown band
    g.fill(cx - (rx - 3), y0 + h, cz - (rz - 2), cx + (rx - 3), y0 + h, cz + (rz - 2), b_sea)
    for dz_m in (-5, 5):
        g.fill(cx, y0 + h + 1, cz + dz_m, cx, y0 + h + 11, cz + dz_m, "iron_bars")
        g.set_block(cx, y0 + h + 12, cz + dz_m, b_sea)

    # Famous Giant Waterfront Blue-Cyan LED Facade Screen on WEST face (x = cx - rx)!
    sx = cx - rx
    for dy in range(16, 78):
        for oz in range(-9, 10):
            # Iconic glowing electric-blue digital skyline wave pattern
            v = math.sin(dy * 0.14 - oz * 0.30) + 0.5 * math.cos(dy * 0.22 + oz * 0.15)
            if v > 0.65:
                blk = b_sea
            elif v > 0.0:
                blk = b_cyan_c
            else:
                blk = b_blue_c
            g.set_block(sx, y0 + dy, cz + oz, blk)
    # Glowing cyan skyline peaks silhouette across bottom of Citigroup screen
    for oz in range(-9, 10):
        peak_h = 26 + int(round(10 * abs(math.sin(oz * 0.55))))
        g.set_block(sx, y0 + peak_h, cz + oz, b_white)


def build_shangri_la_and_super_brand_mall(g: WorldGrid) -> None:
    """
    Build Pudong Shangri-La Hotel Twin Wings (-94, 72) and
    Super Brand Mall (正大广场, -78, 12, 50x40, H=30).
    """
    print("  [District] Building Pudong Shangri-La & Super Brand Mall (正大广场)...")
    y0 = SIDEWALK_Y

    # ---------------- 1. 浦东香格里拉大酒店 (Pudong Shangri-La, -94, 72) ----------------
    # River Wing (West curved hotel block, -104, 72, 16x32, H=54)
    cx, cz = -104, 72
    for dy in range(1, 55):
        y = y0 + dy
        for oz in range(-16, 17):
            # Gentle curved river-facing bow
            curve = int(round(2.5 * math.cos(oz / 16.0 * math.pi * 0.5)))
            x_min, x_max = cx - 7 - curve, cx + 7
            for x in range(x_min, x_max + 1):
                is_edge = (x == x_min) or (x == x_max) or (abs(oz) == 16)
                if not is_edge:
                    if dy % 4 == 0:
                        g.set_block(x, y, cz + oz, "smooth_sandstone")
                    continue
                if dy in (53, 54):
                    g.set_block(x, y, cz + oz, "ochre_froglight" if dy == 54 else "smooth_sandstone")
                elif dy % 4 == 0:
                    g.set_block(x, y, cz + oz, "smooth_sandstone")
                elif (x + oz) % 3 == 0:
                    g.set_block(x, y, cz + oz, "sandstone")
                else:
                    g.set_block(x, y, cz + oz, "light_blue_stained_glass")

    # Grand Tower (East taller elliptical luxury wing, -78, 72, H=78)
    cx2, cz2 = -78, 72
    for dy in range(1, 79):
        y = y0 + dy
        rx_e = 11.0 if dy < 68 else 11.0 - (dy - 68) * 0.35
        rz_e = 13.0 if dy < 68 else 13.0 - (dy - 68) * 0.35
        for oz in range(-14, 15):
            for ox in range(-12, 13):
                d = (ox / rx_e) ** 2 + (oz / rz_e) ** 2
                if d > 1.0:
                    continue
                is_edge = d > 0.78
                if is_edge:
                    if dy == 78:
                        g.set_block(cx2 + ox, y, cz2 + oz, "ochre_froglight")
                    elif dy % 4 == 0:
                        g.set_block(cx2 + ox, y, cz2 + oz, "smooth_quartz")
                    elif (ox + oz) % 4 == 0:
                        g.set_block(cx2 + ox, y, cz2 + oz, "smooth_sandstone")
                    else:
                        g.set_block(cx2 + ox, y, cz2 + oz, "cyan_stained_glass")
                elif dy % 4 == 0:
                    g.set_block(cx2 + ox, y, cz2 + oz, "light_gray_concrete")

    # ---------------- 2. 正大广场 (Super Brand Mall, -78, 12, 50x40, H=30) ----------------
    mx, mz = -78, 12
    x0, x1 = mx - 25, mx + 25  # -103..-53
    z0, z1 = mz - 20, mz + 20  # -8..+32
    g.fill(x0 - 2, y0, z0 - 2, x1 + 2, y0, z1 + 2, "polished_andesite")

    for dy in range(1, 30):
        y = y0 + dy
        # Terraced setback on upper retail floors (dy > 20)
        s = 0 if dy <= 20 else 4
        for z in range(z0 + s, z1 - s + 1):
            for x in range(x0 + s, x1 - s + 1):
                is_edge = (x == x0 + s) or (x == x1 - s) or (z == z0 + s) or (z == z1 - s)
                if not is_edge:
                    if dy % 6 == 0:
                        g.set_block(x, y, z, "smooth_quartz")
                    continue
                if dy % 6 == 0:
                    g.set_block(x, y, z, "smooth_quartz")
                elif dy in (20, 29):
                    g.set_block(x, y, z, "ochre_froglight" if (x + z) % 2 == 0 else "smooth_sandstone")
                elif ((x + z) % 5 == 0):
                    g.set_block(x, y, z, "orange_terracotta" if dy < 18 else "smooth_sandstone")
                else:
                    g.set_block(x, y, z, "light_blue_stained_glass" if dy > 8 else "yellow_stained_glass")
    # Rooftop garden & massive arched glass atrium skylight!
    g.fill(x0 + 4, y0 + 30, z0 + 4, x1 - 4, y0 + 30, z1 - 4, "smooth_quartz")
    g.fill(x0 + 6, y0 + 30, z0 + 6, x1 - 6, y0 + 30, z1 - 6, "grass_block")
    # Arched glass barrel-vault skylight across mall center
    for dz in range(-7, 8):
        arch = int(round(5.0 * math.cos(dz / 7.5 * math.pi * 0.5)))
        g.fill(x0 + 10, y0 + 30 + arch, mz + dz, x1 - 10, y0 + 30 + arch, mz + dz, "white_stained_glass")
        if abs(dz) == 7:
            g.fill(x0 + 10, y0 + 30, mz + dz, x1 - 10, y0 + 30, mz + dz, "sea_lantern")
    # Grand curved glass entrance rotunda on East face receiving the Mingzhu Ring Skybridge!
    g.draw_cylinder(x1, mz, y0 + 1, y0 + 24, 9.5, "light_blue_stained_glass", r_inner=8.2)
    g.draw_cylinder(x1, mz, y0 + 8, y0 + 8, 10.0, "smooth_quartz", r_inner=8.0)
    g.draw_cylinder(x1, mz, y0 + 24, y0 + 24, 10.0, "ochre_froglight", r_inner=8.5)
    # Direct entry opening from Mingzhu Ring Skybridge (Y = -31)
    g.fill(x1 - 2, -30, mz - 4, x1 + 10, -26, mz + 4, "air")


def build_convention_center_and_aquarium(g: WorldGrid) -> None:
    """
    Build the two iconic Northern Lujiazui cultural landmarks:
    1. 上海国际会议中心 (Shanghai Int'l Convention Center, -104, -144) — Twin Giant Glazed Earth Spheres!
    2. 上海海洋水族馆 (Shanghai Ocean Aquarium, -6, -152) — Twin Azure Glass Pyramids!
    """
    print("  [District] Building Int'l Convention Center (twin Earth globes) & Ocean Aquarium...")
    y0 = SIDEWALK_Y

    # ---------------- 1. 上海国际会议中心 (-104, -144) ----------------
    cx, cz = -104, -144
    # Sweeping terraced white-marble & sapphire-glass podium overlooking the Huangpu bend
    g.fill(cx - 24, y0, cz - 14, cx + 24, y0, cz + 14, "smooth_quartz")
    for dy in range(1, 16):
        y = y0 + dy
        blk = "smooth_quartz" if dy in (1, 5, 10, 15) else "blue_stained_glass"
        g.fill_hollow_box(cx - 22, y, cz - 12, cx + 22, y, cz + 12, blk)
    g.fill(cx - 22, y0 + 16, cz - 12, cx + 22, y0 + 16, cz + 12, "smooth_quartz")

    # Iconic Twin Glazed Earth Spheres (East Globe R=12, West Globe R=9) with green continents & ocean blue!
    def build_earth_globe(gx: int, gy: int, gz: int, rad: float):
        ir = int(math.ceil(rad + 1))
        for oy in range(-ir, ir + 1):
            for oz in range(-ir, ir + 1):
                for ox in range(-ir, ir + 1):
                    d = math.sqrt(ox * ox + oy * oy + oz * oz)
                    if rad - 1.5 <= d <= rad + 0.3:
                        ang = math.atan2(oz, ox)
                        lat = oy / max(rad, 1.0)
                        # Procedural stylized continents + crisp white geodesic latitude/longitude lines
                        if abs(oy) % 4 == 0 or abs(math.sin(ang * 4.0)) > 0.96:
                            blk = "white_concrete"
                        else:
                            cont = math.sin(ang * 2.5 + lat * 2.0) + 0.6 * math.cos(ang * 4.0 - lat * 3.5)
                            if cont > 0.45:
                                blk = "lime_stained_glass" if (ox + oy) % 2 == 0 else "emerald_block"
                            else:
                                blk = "blue_stained_glass" if (ox + oz) % 2 == 0 else "cyan_stained_glass"
                        g.set_block(gx + ox, gy + oy, gz + oz, blk)
                    elif rad - 2.6 <= d < rad - 1.5:
                        g.set_block(gx + ox, gy + oy, gz + oz, "sea_lantern")

    build_earth_globe(cx + 9, y0 + 23, cz, 12.0)
    build_earth_globe(cx - 11, y0 + 21, cz, 9.0)

    # ---------------- 2. 上海海洋水族馆 (Shanghai Ocean Aquarium, -6, -152) ----------------
    ax, az = -6, -152
    g.fill(ax - 18, y0, az - 14, ax + 18, y0, az + 14, "smooth_quartz")
    for dy in range(1, 11):
        y = y0 + dy
        blk = "white_concrete" if dy in (1, 5, 10) else "cyan_stained_glass"
        g.fill_hollow_box(ax - 17, y, az - 13, ax + 17, y, az + 13, blk)
    g.fill(ax - 17, y0 + 11, az - 13, ax + 17, y0 + 11, az + 13, "light_blue_concrete")

    # Iconic Twin Translucent Azure Glass Pyramids on roof!
    for px_c, pz_c, p_rad, p_h in [(ax - 6, az, 10, 14), (ax + 8, az + 1, 8, 11)]:
        for dy in range(p_h + 1):
            r_cur = max(0, int(round(p_rad * (1.0 - dy / float(p_h)))))
            for oz in range(-r_cur, r_cur + 1):
                for ox in range(-r_cur, r_cur + 1):
                    is_edge = (abs(ox) == r_cur) or (abs(oz) == r_cur)
                    if is_edge:
                        is_rib = (abs(ox) == r_cur and abs(oz) == r_cur) or (dy % 3 == 0)
                        g.set_block(
                            px_c + ox, y0 + 11 + dy, pz_c + oz,
                            "white_concrete" if is_rib else "light_blue_stained_glass",
                        )
        g.set_block(px_c, y0 + 11 + p_h, pz_c, "sea_lantern")
        g.fill(px_c - 2, y0 + 11, pz_c - 2, px_c + 2, y0 + 11, pz_c + 2, "sea_lantern")


def build_cbd_skyline_towers(g: WorldGrid) -> None:
    """
    Build the iconic Financial District CBD Skyline Towers surrounding Lujiazui Central Green
    and framing the Three-Piece Suite so Lujiazui looks like a genuine dense megacity CBD!
    """
    print("  [CBD] Building 10 distinctive Lujiazui CBD skyscrapers...")
    y0 = SIDEWALK_Y

    # ---------------- 1. 中银大厦 (Bank of China Tower, 202, -26, H=116): Iconic 45° Slanted Wedge Roof! ----------------
    cx, cz, rx, rz, h = 202, -26, 13, 13, 116
    for dy in range(1, h + 1):
        y = y0 + dy
        for oz in range(-rz, rz + 1):
            for ox in range(-rx, rx + 1):
                # Steep 45-degree sloped roof cut across top 26 blocks (sloping upward toward West/Central Green!)
                if dy > h - 26:
                    max_dy = h - int(round((ox + rx) * (26.0 / (2 * rx))))
                    if dy > max_dy:
                        continue
                    is_slope_rim = (dy >= max_dy - 1)
                else:
                    is_slope_rim = False
                is_edge = (abs(ox) == rx) or (abs(oz) == rz)
                if is_slope_rim:
                    g.set_block(cx + ox, y, cz + oz, "sea_lantern" if is_edge else "light_blue_stained_glass")
                elif is_edge:
                    if dy % 4 == 0:
                        g.set_block(cx + ox, y, cz + oz, "white_concrete")
                    elif abs(ox) == rx and abs(oz) == rz:
                        g.set_block(cx + ox, y, cz + oz, "smooth_quartz")
                    else:
                        g.set_block(cx + ox, y, cz + oz, "blue_stained_glass" if (ox + oz) % 2 == 0 else "cyan_stained_glass")
                elif dy % 4 == 0:
                    g.set_block(cx + ox, y, cz + oz, "gray_concrete")

    # ---------------- 2. 交银金融大厦 (Bank of Communications, 204, -96, H=132): Twin Staggered Slabs + Skybridge! ----------------
    cx, cz = 204, -96
    # West Slab (higher, H=132) & East Slab (staggered, H=114) separated by central glowing glass gap
    for sx, sh, sp_h in [(cx - 9, 132, 16), (cx + 9, 114, 12)]:
        for dy in range(1, sh + 1):
            y = y0 + dy
            # Pointed slanted top fin on outer side
            for oz in range(-10, 11):
                for ox in range(-6, 7):
                    if dy > sh - 16:
                        frac = (dy - (sh - 16)) / 16.0
                        if abs(oz) > 10 * (1.0 - frac * 0.65):
                            continue
                    is_edge = (abs(ox) == 6) or (abs(oz) == 10)
                    if is_edge:
                        if dy % 4 == 0:
                            g.set_block(sx + ox, y, cz + oz, "light_gray_concrete")
                        elif dy > sh - 14 and abs(ox) == 6:
                            g.set_block(sx + ox, y, cz + oz, "sea_lantern" if dy % 2 == 0 else "white_concrete")
                        else:
                            g.set_block(sx + ox, y, cz + oz, "light_blue_stained_glass" if (ox + dy) % 3 != 0 else "cyan_stained_glass")
                    elif dy % 4 == 0:
                        g.set_block(sx + ox, y, cz + oz, "gray_concrete")
        g.fill(sx, y0 + sh + 1, cz, sx, y0 + sh + sp_h, cz, "iron_bars")
        g.set_block(sx, y0 + sh + sp_h + 1, cz, "sea_lantern")
    # High-altitude suspended glass skybridge linking the twin slabs (dy = 76..86)!
    g.fill(cx - 3, y0 + 76, cz - 5, cx + 3, y0 + 86, cz + 5, "cyan_stained_glass")
    g.fill(cx - 3, y0 + 77, cz - 4, cx + 3, y0 + 85, cz + 4, "air")
    g.fill(cx - 3, y0 + 76, cz - 5, cx + 3, y0 + 76, cz + 5, "sea_lantern")
    g.fill(cx - 3, y0 + 86, cz - 5, cx + 3, y0 + 86, cz + 5, "white_concrete")

    # ---------------- 3. 上海银行大厦 (Bank of Shanghai HQ, 132, -162, H=126): Kenzo Tange Hollow Top Sky-Portal! ----------------
    cx, cz, rx, rz, h = 132, -162, 14, 11, 126
    for dy in range(1, h + 1):
        y = y0 + dy
        for oz in range(-rz, rz + 1):
            for ox in range(-rx, rx + 1):
                # Monumental hollow rectangular sky-portal cut cleanly through Z near the top (dy = 96..114, |ox| <= 7)!
                if 96 <= dy <= 114 and abs(ox) <= 7:
                    continue
                is_edge = (abs(ox) == rx) or (abs(oz) == rz) or (96 <= dy <= 114 and abs(ox) == 8) or (dy in (95, 115) and abs(ox) <= 8)
                if is_edge:
                    if (dy in (95, 115) and abs(ox) <= 8) or (96 <= dy <= 114 and abs(ox) == 8):
                        g.set_block(cx + ox, y, cz + oz, "ochre_froglight" if dy % 2 == 0 else "smooth_quartz")
                    elif dy % 5 == 0:
                        g.set_block(cx + ox, y, cz + oz, "polished_diorite")
                    elif abs(ox) >= rx - 2:
                        g.set_block(cx + ox, y, cz + oz, "light_gray_concrete")
                    else:
                        g.set_block(cx + ox, y, cz + oz, "gray_stained_glass" if (ox + dy) % 2 == 0 else "light_blue_stained_glass")
                elif dy % 5 == 0:
                    g.set_block(cx + ox, y, cz + oz, "gray_concrete")
    g.fill(cx - rx, y0 + h + 1, cz - rz, cx + rx, y0 + h + 1, cz + rz, "smooth_quartz")

    # ---------------- 4. 时代金融中心 (One Lujiazui, 206, 36, H=136): Sleek Elliptical Emerald-Blue Tower! ----------------
    cx, cz, h = 206, 36, 136
    for dy in range(1, h + 1):
        y = y0 + dy
        taper = 1.0 - 0.14 * (dy / float(h))
        rx_e, rz_e = 13.5 * taper, 11.5 * taper
        for oz in range(-14, 15):
            for ox in range(-14, 15):
                d = (ox / rx_e) ** 2 + (oz / rz_e) ** 2
                if d > 1.0:
                    continue
                is_edge = d > 0.80
                if is_edge:
                    if dy >= h - 4:
                        g.set_block(cx + ox, y, cz + oz, "sea_lantern" if dy in (h - 4, h) else "cyan_stained_glass")
                    elif dy % 4 == 0:
                        g.set_block(cx + ox, y, cz + oz, "white_concrete")
                    elif (ox % 4 == 0):
                        g.set_block(cx + ox, y, cz + oz, "iron_block")
                    else:
                        g.set_block(cx + ox, y, cz + oz, "cyan_stained_glass" if (ox + oz) % 2 == 0 else "light_blue_stained_glass")
                elif dy % 4 == 0:
                    g.set_block(cx + ox, y, cz + oz, "light_gray_concrete")

    # ---------------- 5. 未来资产大厦 (Mirae Asset Tower, -16, 186, H=94): Chevron Crystalline Blue Tower! ----------------
    cx, cz, rx, rz, h = -16, 186, 12, 12, 94
    for dy in range(1, h + 1):
        y = y0 + dy
        cr = rx - (dy // 38)
        for oz in range(-cr, cr + 1):
            for ox in range(-cr, cr + 1):
                if abs(ox) + abs(oz) > 2 * cr - 3:
                    continue
                is_edge = (abs(ox) == cr) or (abs(oz) == cr) or (abs(ox) + abs(oz) == 2 * cr - 3)
                if is_edge:
                    chevron = ((abs(ox) + abs(oz) + dy) % 14 == 0)
                    if dy >= h - 3:
                        g.set_block(cx + ox, y, cz + oz, "sea_lantern")
                    elif chevron:
                        g.set_block(cx + ox, y, cz + oz, "white_concrete")
                    elif dy % 4 == 0:
                        g.set_block(cx + ox, y, cz + oz, "light_gray_concrete")
                    else:
                        g.set_block(cx + ox, y, cz + oz, "light_blue_stained_glass")
                elif dy % 4 == 0:
                    g.set_block(cx + ox, y, cz + oz, "gray_concrete")

    # ---------------- 6-11. Surrounding Financial District Corporate Skyscrapers (6 distinct modern towers!) ----------------
    # (cx, cz, rx, rz, height, glass_a, glass_b, trim, glow, crown_style)
    infill_specs = [
        # 汇丰银行大楼 / South-West of Shanghai Tower
        (46, 232, 13, 11, 112, "cyan_stained_glass", "light_blue_stained_glass", "smooth_quartz", "sea_lantern", "stepped"),
        # 中国平安金融大厦 / South of SWFC
        (198, 232, 13, 12, 108, "yellow_stained_glass", "orange_stained_glass", "smooth_sandstone", "ochre_froglight", "pyramid"),
        # 渣打银行大厦 / East of One Lujiazui
        (268, 48, 12, 11, 106, "light_blue_stained_glass", "white_stained_glass", "iron_block", "sea_lantern", "slant"),
        # 东亚银行金融大厦 / East of SWFC
        (268, 200, 12, 11, 102, "blue_stained_glass", "cyan_stained_glass", "polished_diorite", "sea_lantern", "fin"),
        # 招商局大厦 / North of Central Green
        (58, -162, 12, 11, 96, "gray_stained_glass", "light_blue_stained_glass", "white_concrete", "ochre_froglight", "stepped"),
        # 太平金融大厦 / NE CBD
        (266, -152, 12, 11, 110, "cyan_stained_glass", "blue_stained_glass", "smooth_quartz", "sea_lantern", "slant"),
        # 东亚/国开行远景高楼 / East of Bank of Communications
        (268, -68, 12, 12, 98, "light_blue_stained_glass", "gray_stained_glass", "polished_andesite", "ochre_froglight", "fin"),
    ]
    for (tx, tz, trx, trz, th, ga, gb, tr, gl, style) in infill_specs:
        _build_modern_cbd_tower(g, tx, tz, y0, trx, trz, th, ga, gb, tr, gl, style)


def _build_modern_cbd_tower(
    g: WorldGrid,
    cx: int,
    cz: int,
    y0: int,
    rx: int,
    rz: int,
    h: int,
    glass_a: str,
    glass_b: str,
    trim: str,
    glow: str,
    style: str,
) -> None:
    """Build a crisp articulated modern corporate skyscraper with distinctive crown & night lights."""
    b_ga = g.b(glass_a)
    b_gb = g.b(glass_b)
    b_tr = g.b(trim)
    b_gl = g.b(glow)
    b_fl = g.b("gray_concrete")
    b_warm = g.b("ochre_froglight")

    # Podium base (height 10)
    g.fill(cx - rx - 2, y0, cz - rz - 2, cx + rx + 2, y0, cz + rz + 2, "polished_andesite")
    for dy in range(1, 10):
        g.fill_hollow_box(
            cx - rx - 1, y0 + dy, cz - rz - 1, cx + rx + 1, y0 + dy, cz + rz + 1,
            b_tr if dy in (1, 5, 9) else b_ga,
        )

    for dy in range(1, h + 1):
        y = y0 + dy
        crx, crz = rx, rz
        if style == "stepped" and dy > h - 18:
            st = (dy - (h - 18)) // 6 + 1
            crx, crz = max(4, rx - st * 2), max(4, rz - st * 2)
        elif style == "pyramid" and dy > h - 16:
            st = (dy - (h - 16)) // 2
            crx, crz = max(1, rx - st), max(1, rz - st)

        for oz in range(-crz, crz + 1):
            for ox in range(-crx, crx + 1):
                if style == "slant" and dy > h - 16:
                    max_dy = h - int(round((ox + crx) * (16.0 / max(1, 2 * crx))))
                    if dy > max_dy:
                        continue
                # Subtle chamfered corners
                if abs(ox) == crx and abs(oz) == crz:
                    continue
                is_edge = (abs(ox) == crx) or (abs(oz) == crz) or (abs(ox) == crx - 1 and abs(oz) == crz - 1)
                if is_edge:
                    if dy >= h - 2 or (style == "slant" and dy >= h - int(round((ox + crx) * (16.0 / max(1, 2 * crx)))) - 1):
                        g.set_block(cx + ox, y, cz + oz, b_gl)
                    elif dy % 4 == 0:
                        g.set_block(cx + ox, y, cz + oz, b_tr)
                    elif (ox % 4 == 0 and abs(oz) == crz) or (oz % 4 == 0 and abs(ox) == crx):
                        g.set_block(cx + ox, y, cz + oz, b_tr)
                    elif ((ox * 5 + oz * 3 + (dy // 4) * 11) % 19 == 0):
                        g.set_block(cx + ox, y, cz + oz, b_warm)
                    else:
                        g.set_block(cx + ox, y, cz + oz, b_ga if (ox + oz + dy) % 3 != 0 else b_gb)
                elif dy % 4 == 0:
                    g.set_block(cx + ox, y, cz + oz, b_fl)
                    if (abs(ox) >= crx - 2 or abs(oz) >= crz - 2) and (ox + oz + dy) % 5 == 0:
                        g.set_block(cx + ox, y, cz + oz, b_warm)

    if style == "fin":
        # Sculpted stepped glass-and-steel crown lantern with glowing ribs (architectural!)
        for dy_f in range(1, 10):
            s_r = max(2, rz - 2 - dy_f // 3)
            g.fill(cx - rx + 2, y0 + h + dy_f, cz - s_r, cx - rx + 2, y0 + h + dy_f, cz + s_r, b_ga if dy_f < 9 else b_gl)
            g.fill(cx + rx - 2, y0 + h + dy_f, cz - s_r, cx + rx - 2, y0 + h + dy_f, cz + s_r, b_ga if dy_f < 9 else b_gl)
            g.set_block(cx - rx + 2, y0 + h + dy_f, cz - s_r, b_tr)
            g.set_block(cx - rx + 2, y0 + h + dy_f, cz + s_r, b_tr)
            g.set_block(cx + rx - 2, y0 + h + dy_f, cz - s_r, b_tr)
            g.set_block(cx + rx - 2, y0 + h + dy_f, cz + s_r, b_tr)
    elif style == "pyramid":
        g.fill(cx, y0 + h + 1, cz, cx, y0 + h + 10, cz, "iron_bars")
        g.set_block(cx, y0 + h + 11, cz, b_gl)
