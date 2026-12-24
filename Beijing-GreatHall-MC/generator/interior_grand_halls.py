"""
Phase 3: Grand State Ceremonial Interiors of the Great Hall of the People:
1. East Wind-Break Vestibule (东门风门厅, X=68..86, Z=-40..+40, 1F/2F/3F)
2. 1F/2F Central Hall (一、二楼中央大厅, X=18..67, Z=-40..+40, Y=5..22):
   - Peach-pink & cream patterned marble floor + grand red ceremonial carpet
   - 20 Tall White-Marble Columns (20根汉白玉明柱)
   - 2F White-Marble Mezzanine Balcony (12m走马廊) with carved balustrades
   - Coffered Ceiling (井字梁顶棚) & 5 Giant Crystal Chandeliers (5组大型水晶吊灯)
   - Twin Monumental Marble Staircases climbing 1F -> 2F -> 3F Golden Hall!
3. 3F Golden Hall (三楼中央大厅 / 金色大厅 — "大会堂第一厅", X=18..67, Z=-40..+40, Y=23..35):
   - 20 Gilded Auspicious-Cloud White-Marble Columns (金色祥云汉白玉大柱)
   - Gold-and-Ivory Carved Beams & Coffered Ceiling + 5 Opulent Crystal & Gold Chandeliers
   - Full Premier's Press Conference (总理中外记者会) Setup: raised gilded head table,
     microphones, floral centerpiece, golden backdrop screen, journalist seating rows & camera stands!
4. 1F North Hall (北大厅 / 风门厅, X=-28..+28, Z=-162..-128, Y=5..14):
   - State Welcome Ceremony Hall with honor-guard crimson carpet, 12 marble columns,
     twin review podiums, Chinese & foreign flag stands
   - Flanking East State Guest Talks Hall (国宾会谈厅) & West State Guest Banquet Hall (国宾宴会厅)!
5. 62-Step White-Marble Grand Staircase (8米宽62级汉白玉大楼梯, Z=-128..-118) ascending
   directly into 2F Welcome Hall (二层迎宾厅, X=-30..+30, Z=-118..-106, Y=15..31):
   - Monumental Masterpiece Painting 《江山如此多娇》 (15m x 8m!) + Golden Calligraphy
   - World-Famous 16m x 23m Giant Hand-Woven Floral Carpet
   - Cloisonne Enamel Urns & Ceremonial Reception Armchairs!
6. 2F/3F Grand State Banquet Hall (国家宴会厅, X=-76..+76, Z=-162..-122, Y=15..31):
   - 28 Tall Gilded Perimeter Columns (28根沥粉贴金大廊柱) & 3F Overlooking Gallery
   - Grid of Round White-Linen State Banquet Tables with floral centerpieces & crimson chairs
   - Grand Head Table (主宾大圆桌) & North Ceremonial Music Stage (grand piano, chime bells & emblem)
   - Colossal Multi-Ring Crystal Ceiling Flower Chandelier + Colorful Gilded Coffered Ceiling (彩色点金藻井)!
"""

from __future__ import annotations

import math

from world_grid import WorldGrid


def _draw_round_banquet_table(g: WorldGrid, cx: int, cz: int, y_floor: int, radius: int = 2, head_table: bool = False) -> None:
    """Build a crisp round white-linen state banquet table surrounded by crimson-and-gold chairs."""
    y = y_floor + 1
    # Central tablecloth pedestal + white linen top
    for dx in range(-radius, radius + 1):
        for dz in range(-radius, radius + 1):
            d = math.hypot(dx, dz)
            if d <= radius + 0.15:
                if d <= radius - 0.65:
                    g.set_block(cx + dx, y, cz + dz, "smooth_quartz" if not head_table else "gold_block")
                    g.set_block(cx + dx, y + 1, cz + dz, "white_carpet")
                else:
                    g.set_block(cx + dx, y, cz + dz, "white_wool")
                    g.set_block(cx + dx, y + 1, cz + dz, "white_carpet")
    # Floral centerpiece vase in exact center of table!
    g.set_block(cx, y + 1, cz, "gold_block" if head_table else "decorated_pot")
    g.set_block(cx, y + 2, cz, "potted_red_tulip" if (cx + cz) % 2 == 0 else "potted_white_tulip")
    if head_table:
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            g.set_block(cx + dx, y + 1, cz + dz, "potted_red_tulip")

    # Surrounding crimson banquet chairs facing inward toward table center!
    chair_r = radius + 1
    chair_offsets = [
        (0, -chair_r, "north"),
        (0, chair_r, "south"),
        (-chair_r, 0, "west"),
        (chair_r, 0, "east"),
        (-radius, -radius, "north"),
        (radius, -radius, "north"),
        (-radius, radius, "south"),
        (radius, radius, "south"),
    ]
    for dx, dz, facing in chair_offsets:
        g.set_block(cx + dx, y, cz + dz, f"crimson_stairs[facing={facing}]")


def build_central_and_golden_halls(g: WorldGrid) -> None:
    """Build East Vestibule, 1F/2F Central Hall (20 columns) & 3F Golden Hall (Press Conference!)."""
    print("  [Phase 3] Building East Vestibule, Central Hall (20 Columns) & 3F Golden Hall...")

    # =========================================================================
    # 1. EAST WIND-BREAK VESTIBULE (东门风门厅, X=68..86, Z=-40..+40, 1F=5..14)
    # =========================================================================
    # Open dividing colonnade wall between Vestibule (X=68..86) and Central Hall (X=18..67) at X=68
    g.fill(68, 5, -40, 86, 5, 40, "polished_diorite")
    for z in range(-38, 39, 4):
        g.fill(68, 5, z, 86, 5, z, "polished_granite")  # rose-pink & cream marble floor bands
    # Grand red carpet continuing straight from East Portico through Vestibule into Central Hall!
    g.fill(68, 6, -4, 86, 6, 4, "red_carpet")
    g.fill(68, 6, -5, 86, 6, -5, "yellow_carpet")
    g.fill(68, 6, 5, 86, 6, 5, "yellow_carpet")

    # Vestibule warm coffered ceiling lights at Y=14
    for vz in range(-32, 33, 8):
        g.set_block(77, 14, vz, "ochre_froglight")
        g.set_block(82, 14, vz, "sea_lantern")
    # Coatrooms / VIP Reception counters along North & South vestibule ends (Z=±36)
    for sign in (-1, 1):
        cz = sign * 36
        g.fill(71, 6, cz, 83, 6, cz, "dark_oak_planks")
        g.fill(71, 7, cz, 83, 7, cz, "smooth_quartz_slab[type=bottom]")
        g.set_block(77, 8, cz, "potted_white_tulip")

    # Open colonnade arches between East Vestibule & Central Hall at X=68 (5 wide portals!)
    g.fill(68, 6, -40, 68, 14, 40, "smooth_quartz")
    for pz in (-26, -13, 0, 13, 26):
        g.fill(68, 6, pz - 4, 68, 12, pz + 4, "air")
        g.fill(68, 13, pz - 4, 68, 13, pz + 4, "gold_block")
    # 2F & 3F East Foyer Galleries (X=68..86, Y=15..22 & Y=23..35)
    g.fill(68, 15, -40, 86, 15, 40, "smooth_quartz")
    g.fill(72, 16, -34, 82, 16, 34, "red_carpet")
    g.fill(68, 23, -40, 86, 23, 40, "smooth_quartz")
    g.fill(72, 24, -34, 82, 24, 34, "red_carpet")
    for vz in range(-32, 33, 8):
        g.set_block(77, 22, vz, "ochre_froglight")
        g.set_block(77, 34, vz, "ochre_froglight")

    # =========================================================================
    # 2. 1F / 2F CENTRAL HALL (中央大厅, X=18..67, Z=-40..+40, Y=5..22)
    # =========================================================================
    # Carve soaring double-height atrium (Y=6..22) cleanly open in center, leaving 2F 12m Mezzanine Balcony!
    g.fill(18, 6, -40, 67, 22, 40, "air")
    # Peach-pink & cream marble checkerboard geometric floor (桃红色大理石地板!)
    for x in range(18, 68):
        for z in range(-40, 41):
            if (x // 4 + z // 4) % 2 == 0:
                blk = "polished_granite" if (x % 4 == 0 or z % 4 == 0) else "white_terracotta"
            else:
                blk = "smooth_quartz"
            g.set_block(x, 5, z, blk)
    # Monumental red-and-gold ceremonial carpet axes across Central Hall
    g.fill(18, 6, -4, 67, 6, 4, "red_carpet")
    g.fill(18, 6, -5, 67, 6, -5, "yellow_carpet")
    g.fill(18, 6, 5, 67, 6, 5, "yellow_carpet")
    g.fill(46, 6, -40, 54, 6, 40, "red_carpet")  # N-S Grand Ceremonial Cross Axis!

    # 2F White-Marble Mezzanine Balcony (12m宽二层汉白玉回廊 / 走马廊 at Y=15!)
    # Runs along West (X=18..28, opening to 2F Auditorium doors!), East (X=57..67), North (Z=-40..-29), South (Z=29..40)
    g.fill(18, 15, -40, 28, 15, 40, "smooth_quartz")
    g.fill(57, 15, -40, 67, 15, 40, "smooth_quartz")
    g.fill(18, 15, -40, 67, 15, -29, "smooth_quartz")
    g.fill(18, 15, 29, 67, 15, 40, "smooth_quartz")
    # Red carpet along 2F Mezzanine walkway
    g.fill(20, 16, -37, 26, 16, 37, "red_carpet")
    g.fill(59, 16, -37, 65, 16, 37, "red_carpet")
    g.fill(20, 16, -37, 65, 16, -31, "red_carpet")
    g.fill(20, 16, 31, 65, 16, 37, "red_carpet")
    # Carved White-Marble Balustrades (汉白玉走马廊栏板) wrapping inner atrium edge!
    g.fill(28, 16, -29, 28, 16, 29, "diorite_wall")
    g.fill(57, 16, -29, 57, 16, 29, "diorite_wall")
    g.fill(28, 16, -29, 57, 16, -29, "diorite_wall")
    g.fill(28, 16, 29, 57, 16, 29, "diorite_wall")
    # Gold handrail trim on marble corner posts
    for bx in (28, 38, 48, 57):
        g.set_block(bx, 16, -29, "chiseled_quartz_block")
        g.set_block(bx, 17, -29, "smooth_quartz_slab[type=bottom]")
        g.set_block(bx, 16, 29, "chiseled_quartz_block")
        g.set_block(bx, 17, 29, "smooth_quartz_slab[type=bottom]")

    # EXACT 20 TALL WHITE-MARBLE COLUMNS (20根汉白玉明柱) surrounding the Central Hall Atrium!
    # 6 along West atrium rim (X=28) + 6 along East atrium rim (X=57) + 4 along North rim (Z=-29) + 4 along South rim (Z=+29) = 20!
    col_coords_20 = (
        [(28, z) for z in (-29, -18, -7, 7, 18, 29)]
        + [(57, z) for z in (-29, -18, -7, 7, 18, 29)]
        + [(x, -29) for x in (35, 42, 49, 53)]
        + [(x, 29) for x in (35, 42, 49, 53)]
    )
    # Clean symmetrical 20 columns: 6 on X=28, 6 on X=57, 4 on Z=-29 (X=34,40,46,52), 4 on Z=29 (X=34,40,46,52)!
    col_coords_20 = (
        [(28, z) for z in (-29, -18, -6, 6, 18, 29)]
        + [(57, z) for z in (-29, -18, -6, 6, 18, 29)]
        + [(x, -29) for x in (34, 40, 45, 51)]
        + [(x, 29) for x in (34, 40, 45, 51)]
    )
    for cx, cz in col_coords_20:
        g.draw_monumental_column(
            cx=cx,
            cz=cz,
            y_base=6,
            y_top=22,
            radius=0.85,
            shaft_blk="smooth_quartz",
            flute_blk="quartz_pillar",
            base_blk="polished_granite",
            capital_blk="chiseled_quartz_block",
            gold_accent=True,
        )

    # Central Hall Coffered Ceiling (井字梁顶棚 at Y=22) + 5 Giant Crystal Chandeliers (5组大型水晶吊灯)!
    g.fill(18, 23, -40, 67, 23, 40, "smooth_quartz")
    for x in range(28, 58):
        for z in range(-29, 30):
            if (x - 28) % 6 == 0 or (z + 29) % 6 == 0:
                g.set_block(x, 22, z, "smooth_quartz")
                if (x + z) % 2 == 0:
                    g.set_block(x, 22, z, "gold_block")
    # 5 Grand Crystal Chandeliers hanging over Central Hall Atrium!
    for lx, lz in ((42, 0), (35, -16), (50, -16), (35, 16), (50, 16)):
        g.draw_crystal_chandelier(lx, lz, y_ceiling=22, drop=4, radius=2, style="crystal")

    # Twin Monumental Marble Staircases connecting 1F (Y=5) -> 2F (Y=15) -> 3F Golden Hall (Y=23)!
    # North Grand Staircase (ascending West from X=64 to X=54 along Z=-35, then 2F->3F along Z=-36 X=42..34!)
    g.draw_staircase(64, -35, 5, 15, width=6, ascend_dir="west", stair_blk="smooth_quartz_stairs", solid_blk="smooth_quartz", railing_blk="diorite_wall")
    g.draw_staircase(44, -35, 15, 23, width=6, ascend_dir="west", stair_blk="smooth_quartz_stairs", solid_blk="smooth_quartz", railing_blk="diorite_wall")
    # South Grand Staircase (symmetrical mirror!)
    g.draw_staircase(64, 35, 5, 15, width=6, ascend_dir="west", stair_blk="smooth_quartz_stairs", solid_blk="smooth_quartz", railing_blk="diorite_wall")
    g.draw_staircase(44, 35, 15, 23, width=6, ascend_dir="west", stair_blk="smooth_quartz_stairs", solid_blk="smooth_quartz", railing_blk="diorite_wall")
    # Ensure clear headroom over 2F->3F staircase openings into 3F Golden Hall!
    g.fill(34, 23, -38, 45, 27, -32, "air")
    g.fill(34, 23, 32, 45, 27, 38, "air")
    # Protective white marble balustrades around stairwell openings on 3F
    g.fill(34, 24, -32, 45, 24, -32, "diorite_wall")
    g.fill(34, 24, 32, 45, 24, 32, "diorite_wall")

    # Ceremonial Bronze Cloisonne Urns & Fresh Flowers flanking Central Hall main axis
    for uz in (-9, 9):
        for ux in (32, 53):
            g.set_block(ux, 6, uz, "smooth_quartz")
            g.set_block(ux, 7, uz, "decorated_pot")
            g.set_block(ux, 8, uz, "potted_red_tulip")

    g.add_text_display(67.2, 13.5, 0.5, -90.0, "中央大厅", color="#FFD700", scale_x=3.0, scale_y=3.0, background=0xE04A0E0E)

    # =========================================================================
    # 3. 3F GOLDEN HALL (金色大厅 · 三楼中央大厅 — "大会堂第一厅", Y=23..35)
    # =========================================================================
    g.fill(18, 24, -40, 67, 35, 40, "air")
    # Opulent White-Marble & Gold-Bordered Ceremonial Floor!
    for x in range(18, 68):
        for z in range(-40, 41):
            if 34 <= x <= 45 and (abs(z) >= 32 and abs(z) <= 38):
                continue  # keep stairwell openings clear!
            is_border = (x in (20, 65) or abs(z) == 30 or abs(z) == 22)
            blk = "gold_block" if is_border else ("smooth_quartz" if (x // 3 + z // 3) % 2 == 0 else "polished_diorite")
            g.set_block(x, 23, z, blk)
    # Royal Crimson Carpet with Golden Trim across Golden Hall Press Conference Floor
    g.fill(26, 24, -21, 61, 24, 21, "red_carpet")
    g.fill(26, 24, -21, 61, 24, -21, "yellow_carpet")
    g.fill(26, 24, 21, 61, 24, 21, "yellow_carpet")
    g.fill(26, 24, -21, 26, 24, 21, "yellow_carpet")
    g.fill(61, 24, -21, 61, 24, 21, "yellow_carpet")

    # 20 GILDED AUSPICIOUS-CLOUD WHITE-MARBLE COLUMNS (金色祥云汉白玉大柱, Y=24..34!)
    for cx, cz in col_coords_20:
        g.draw_monumental_column(
            cx=cx,
            cz=cz,
            y_base=24,
            y_top=34,
            radius=0.85,
            shaft_blk="smooth_quartz",
            flute_blk="gold_block",  # gleaming vertical gold-cloud fluting!
            base_blk="gold_block",
            capital_blk="gold_block",
            gold_accent=True,
        )

    # Golden Carved Beam Coffered Ceiling (雕梁画栋金色藻井, Y=34..35) + 5 Grand Crystal & Gold Chandeliers!
    g.fill(18, 35, -40, 67, 35, 40, "smooth_sandstone")
    for x in range(20, 66):
        for z in range(-38, 39):
            if (x % 6 == 0) or (z % 6 == 0):
                g.set_block(x, 34, z, "gold_block")
            elif (x % 6 == 3) and (z % 6 == 3):
                g.set_block(x, 34, z, "ochre_froglight")
            else:
                g.set_block(x, 35, z, "yellow_terracotta" if (x + z) % 2 == 0 else "smooth_sandstone")
    for lx, lz in ((43, 0), (35, -14), (51, -14), (35, 14), (51, 14)):
        g.draw_crystal_chandelier(lx, lz, y_ceiling=34, drop=4, radius=2, style="gold")

    # PREMIER'S PRESS CONFERENCE (全国两会总理中外记者会) FULL SETUP!
    # Raised Gilded Dais on West side of Golden Hall (X=28..34, Z=-12..+12, Y=24)
    g.fill(28, 24, -12, 34, 24, 12, "smooth_quartz")
    g.fill(29, 25, -11, 33, 25, 11, "red_carpet")
    # Monumental Golden Auspicious-Cloud Backdrop Screen behind Press Table (X=27, Z=-11..+11, Y=24..31)
    g.draw_framed_mural(27, 25, 0, width=21, height=7, facing="east", theme="imperial", frame_blk="gold_block")
    # Press Conference Long Head Table draped in crimson & gold (X=32, Z=-8..+8)
    g.fill(32, 25, -8, 33, 25, 8, "red_wool")
    g.fill(32, 26, -8, 33, 26, 8, "yellow_carpet")
    for mz in (-6, -3, 0, 3, 6):
        g.set_block(33, 26, mz, "end_rod[facing=up]")  # Microphones!
        g.set_block(30, 25, mz, "spruce_stairs[facing=west]")  # Premier & Minister chairs facing East!
    g.set_block(33, 26, -8, "potted_red_tulip")
    g.set_block(33, 26, 8, "potted_red_tulip")

    # Hundreds of Journalist Seats in tidy facing rows (X=38..56, Z=-16..+16) + TV Camera Platform at rear (X=58..60)!
    for jx in range(38, 56, 3):
        for jz in range(-15, 16):
            if abs(jz) <= 1 or abs(jz) == 9:
                continue  # journalist aisles
            if jz % 2 == 0:
                g.set_block(jx, 24, jz, "spruce_stairs[facing=east]")  # facing West toward Premier's Dais!
    # TV Broadcast Camera Tripod Platform at East Rear (X=58..60, Z=-8..+8)
    g.fill(58, 24, -8, 60, 24, 8, "dark_oak_planks")
    for cz in (-6, -2, 2, 6):
        g.set_block(59, 25, cz, "iron_bars")
        g.set_block(59, 26, cz, "black_concrete")  # broadcast camera head!

    g.add_text_display(27.8, 32.6, 0.5, -90.0, "金色大厅 · 三楼中央大厅", color="#FFE45E", scale_x=3.0, scale_y=3.0, background=0xE07A5000)


def build_north_welcome_and_banquet_halls(g: WorldGrid) -> None:
    """
    Build North Wing Grand Ceremonial Suite:
    - 1F North Hall (北大厅 / 风门厅) + East Guest Talks Hall (国宾会谈厅) + West Guest Banquet Hall (国宾宴会厅)
    - 8m-Wide 62-Step White-Marble Grand Staircase (汉白玉大楼梯)
    - 2F Welcome Hall (迎宾厅) with 《江山如此多娇》 & Giant 16m x 23m Hand-Woven Carpet
    - 2F/3F Grand State Banquet Hall (国家宴会厅) with 28 Gilded Columns, Round Banquet Tables & Crystal Flower Dome!
    """
    print("  [Phase 3] Building North Hall, 62-Step Marble Stair, Welcome Hall (《江山如此多娇》) & Banquet Hall...")

    # =========================================================================
    # 1. 1F NORTH HALL (北大厅 / 国事欢迎仪式大厅, X=-28..+28, Z=-164..-128, Y=5..14)
    # =========================================================================
    g.fill(-78, 6, -165, 96, 14, -106, "air")
    g.fill(-78, 5, -165, 96, 5, -106, "smooth_quartz")

    # Dividing walls creating North Hall (X=-28..+28), West Guest Banquet (X=-78..-29), East Guest Talks (X=+29..+96)
    for wall_x in (-29, 29):
        g.fill(wall_x, 6, -165, wall_x, 14, -106, "smooth_sandstone")
        # Wide ceremonial doorways connecting North Hall to flanking guest halls
        for dz in (-148, -134):
            g.fill(wall_x, 6, dz - 3, wall_x, 11, dz + 3, "air")
            g.fill(wall_x, 12, dz - 3, wall_x, 12, dz + 3, "gold_block")

    # North Hall cream & rose-pink marble floor + Honor Guard Ceremonial Red Carpet!
    for x in range(-28, 29):
        for z in range(-165, -126):
            blk = "polished_granite" if (x % 6 == 0 or z % 6 == 0) else "smooth_quartz"
            g.set_block(x, 5, z, blk)
    g.fill(-6, 6, -165, 6, 6, -128, "red_carpet")
    g.fill(-7, 6, -165, -7, 6, -128, "yellow_carpet")
    g.fill(7, 6, -165, 7, 6, -128, "yellow_carpet")

    # 12 Marble Columns flanking North Hall Welcome Ceremony corridor
    for cx in (-18, 18):
        for cz in (-160, -153, -146, -139, -132, -126):
            g.draw_monumental_column(cx, cz, 6, 14, radius=0.8, shaft_blk="smooth_quartz", flute_blk="quartz_pillar", gold_accent=True)

    # Twin Leader Review Podiums (检阅台) & Ceremonial Flag Row in North Hall
    g.fill(-5, 6, -147, 5, 6, -145, "polished_granite")
    g.fill(-4, 7, -146, 4, 7, -146, "red_carpet")
    for fx in (-12, -10, -8, 8, 10, 12):
        g.fill(fx, 6, -146, fx, 12, -146, "gold_block")
        g.fill(fx, 9, -145, fx, 11, -145, "red_concrete")
    # North Hall ceiling chandeliers
    for cz in (-156, -142, -130):
        g.draw_crystal_chandelier(0, cz, y_ceiling=14, drop=3, radius=2, style="crystal")
    g.add_text_display(0.5, 12.8, -165.2, 0.0, "北大厅 · 国事欢迎仪式厅", color="#FFD700", scale_x=2.6, scale_y=2.6, background=0xE04A0E0E)

    # 1F East State Guest Talks Hall (国宾会谈厅, X=30..94, Z=-164..-112, Y=5..14)
    g.fill(34, 6, -158, 86, 6, -120, "red_carpet")
    g.fill(44, 6, -144, 74, 6, -134, "dark_oak_planks")  # Long diplomatic summit conference table!
    g.fill(45, 7, -143, 73, 7, -135, "green_carpet")
    for tx in range(46, 73, 3):
        g.set_block(tx, 6, -146, "spruce_stairs[facing=north]")
        g.set_block(tx, 6, -132, "spruce_stairs[facing=south]")
        g.set_block(tx, 7, -139, "potted_white_tulip" if tx % 6 == 0 else "flower_pot")
    g.draw_framed_mural(94, 7, -139, width=19, height=6, facing="west", theme="landscape")
    for lx in (46, 60, 74):
        g.draw_crystal_chandelier(lx, -139, y_ceiling=14, drop=3, radius=2, style="crystal")
    g.add_text_display(30.2, 12.2, -148.0, -90.0, "国宾会谈厅", color="#FFD700", scale_x=2.2, scale_y=2.2)

    # 1F West State Guest Banquet Hall (国宾宴会厅, X=-78..-30, Z=-164..-112, Y=5..14)
    g.fill(-74, 6, -158, -34, 6, -120, "red_carpet")
    for tx in (-66, -54, -42):
        for tz in (-148, -132):
            _draw_round_banquet_table(g, tx, tz, y_floor=5, radius=2, head_table=(tx == -54 and tz == -148))
    g.draw_framed_mural(-78, 7, -139, width=19, height=6, facing="east", theme="imperial")
    for lx in (-64, -44):
        g.draw_crystal_chandelier(lx, -139, y_ceiling=14, drop=3, radius=2, style="gold")
    g.add_text_display(-30.2, 12.2, -148.0, 90.0, "国宾宴会厅", color="#FFD700", scale_x=2.2, scale_y=2.2)

    # =========================================================================
    # 2. 62-STEP WHITE-MARBLE GRAND STAIRCASE (8米宽汉白玉大楼梯, Z=-128..-118)
    #    & 2F WELCOME HALL (二层迎宾厅, X=-30..+30, Z=-118..-106, Y=15..31)!
    # =========================================================================
    # Clear vertical staircase & Welcome Hall atrium opening cleanly!
    g.fill(-12, 15, -128, 12, 31, -118, "air")
    g.fill(-30, 16, -118, 30, 31, -106, "air")
    g.fill(-30, 15, -118, 30, 15, -106, "smooth_quartz")

    # Monumental 10m-wide (8m clear tread!) White-Marble Grand Staircase ascending SOUTH from North Hall (Y=5) to Welcome Hall (Y=15)!
    g.draw_staircase(
        x0=0,
        z0=-128,
        y_start=5,
        y_end=15,
        width=10,
        ascend_dir="south",
        stair_blk="smooth_quartz_stairs",
        solid_blk="smooth_quartz",
        carpet_blk=None,
        railing_blk="diorite_wall",
    )
    # Ceremonial crimson velvet runner inlay down the center 6m of the white-marble grand steps!
    for s in range(10):
        g.fill(-2, 6 + s, -128 + s, 2, 6 + s, -128 + s, "red_terracotta")
    # Decorative white marble balustrade guarding the stairwell opening on 2F
    g.fill(-12, 16, -118, -6, 16, -118, "diorite_wall")
    g.fill(6, 16, -118, 12, 16, -118, "diorite_wall")
    g.fill(-12, 16, -128, -12, 16, -118, "diorite_wall")
    g.fill(12, 16, -128, 12, 16, -118, "diorite_wall")

    # 2F WELCOME HALL (二层迎宾厅) — World-Famous Giant 16m x 23m Hand-Woven Floral Carpet!
    for x in range(-14, 15):
        for z in range(-117, -107):
            is_outer = (abs(x) == 14 or z in (-117, -107))
            is_inner = (abs(x) == 11 or z in (-115, -109))
            is_motif = ((abs(x) + abs(z + 112)) % 4 == 0)
            blk = (
                "yellow_carpet"
                if is_outer
                else ("orange_carpet" if is_inner else ("white_carpet" if is_motif and abs(x) <= 8 else "red_carpet"))
            )
            g.set_block(x, 16, z, blk)

    # MONUMENTAL MASTERPIECE PAINTING 《江山如此多娇》 on South Wall of Welcome Hall (Z=-106, facing North!)
    # Positioned directly ahead as leaders & guests ascend the 62-step white-marble staircase!
    g.fill(-30, 16, -106, 30, 31, -106, "smooth_sandstone")
    g.draw_framed_mural(0, 17, -106, width=17, height=9, facing="north", theme="jiangshan", frame_blk="dark_oak_planks")
    # Golden calligraphy inscription "江山如此多娇" + "迎宾厅" plaque!
    g.add_text_display(0.5, 27.6, -106.6, 180.0, "江山如此多娇", color="#FF3B2F", scale_x=3.0, scale_y=3.0, background=0xD8FFF3D6)
    g.add_text_display(0.5, 29.8, -106.6, 180.0, "迎宾厅", color="#FFD700", scale_x=2.4, scale_y=2.4, background=0xE04A0E0E)

    # Flanking Ceremonial Cloisonne Enamel Urns & Leader Photo-Op Armchairs in front of 《江山如此多娇》!
    for ux in (-11, 11):
        g.set_block(ux, 16, -108, "gold_block")
        g.set_block(ux, 17, -108, "decorated_pot")
        g.set_block(ux, 18, -108, "potted_red_tulip")
    for ax in (-5, -3, 3, 5):
        g.set_block(ax, 16, -109, "spruce_stairs[facing=south]")  # facing North toward guests!
    g.set_block(0, 16, -109, "dark_oak_slab[type=top]")
    g.set_block(0, 17, -109, "potted_white_tulip")

    # Welcome Hall Coffered Ceiling & Crystal Chandeliers (Y=31)
    g.fill(-30, 31, -118, 30, 31, -106, "smooth_sandstone")
    for lx in (-16, 0, 16):
        g.draw_crystal_chandelier(lx, -112, y_ceiling=31, drop=4, radius=2, style="gold")

    # Wide Ceremonial Passages & Concourse connecting Welcome Hall East/West into NE/NW Corridors & Banquet Hall!
    g.fill(24, 16, -118, 92, 22, -106, "air")
    g.fill(31, 15, -118, 92, 15, -106, "smooth_quartz")
    g.fill(31, 16, -115, 76, 16, -109, "red_carpet")
    for lx in range(36, 86, 12):
        g.set_block(lx, 22, -112, "ochre_froglight")
    # Open wide arched portals from 2F East Concourse NORTH directly into Grand State Banquet Hall (Z=-120)!
    for px in (38, 52, 66):
        g.fill(px - 3, 16, -121, px + 3, 21, -118, "air")
        g.fill(px - 3, 22, -120, px + 3, 22, -120, "gold_block")
    # West 2F Concourse linking Welcome Hall to NW Gallery & Banquet Hall
    g.fill(-78, 16, -118, -24, 22, -106, "air")
    g.fill(-78, 15, -118, -31, 15, -106, "smooth_quartz")
    g.fill(-76, 16, -115, -31, 16, -109, "red_carpet")
    for px in (-66, -52, -38):
        g.fill(px - 3, 16, -121, px + 3, 21, -118, "air")
        g.fill(px - 3, 22, -120, px + 3, 22, -120, "gold_block")

    # =========================================================================
    # 3. 2F/3F GRAND STATE BANQUET HALL (国家宴会厅, X=-76..+76, Z=-162..-120, Y=15..31)
    # =========================================================================
    # Clear monumental 152m x 42m x 16m double-height banquet hall volume!
    g.fill(-76, 16, -162, 76, 31, -120, "air")
    g.fill(-76, 15, -162, 76, 15, -120, "birch_planks")  # lustrous parquet ballroom hardwood floor!
    # Re-open stairwell cutout in South-Center (X=-11..+11, Z=-128..-118) cleanly!
    g.fill(-11, 15, -128, 11, 31, -119, "air")
    # Re-apply stairwell top landing bridges East/West of stairs (X=-26..-12 and X=+12..+26)
    g.fill(-26, 15, -128, -12, 15, -118, "smooth_quartz")
    g.fill(12, 15, -128, 26, 15, -118, "smooth_quartz")
    # Re-lay the 62-step marble grand stairs intact!
    g.draw_staircase(0, -128, 5, 15, width=10, ascend_dir="south", stair_blk="smooth_quartz_stairs", solid_blk="smooth_quartz", railing_blk="diorite_wall")
    for s in range(10):
        g.fill(-2, 6 + s, -128 + s, 2, 6 + s, -128 + s, "red_terracotta")
    g.fill(-12, 16, -128, -12, 16, -118, "diorite_wall")
    g.fill(12, 16, -128, 12, 16, -118, "diorite_wall")
    g.fill(-12, 16, -128, 12, 16, -128, "diorite_wall")

    # Grand Banquet Hall Red & Gold Woven Carpet Perimeter & Center Aisle
    g.fill(-66, 16, -158, 66, 16, -130, "red_carpet")
    g.fill(-66, 16, -158, 66, 16, -158, "yellow_carpet")
    g.fill(-66, 16, -130, 66, 16, -130, "yellow_carpet")

    # 3F OVERLOOKING BANQUET BALCONY GALLERY (三层宴会厅回廊 at Y=23!)
    g.fill(-76, 23, -162, -68, 23, -120, "smooth_sandstone")
    g.fill(68, 23, -162, 76, 23, -120, "smooth_sandstone")
    g.fill(-76, 23, -162, 76, 23, -158, "smooth_sandstone")
    g.fill(-68, 24, -158, -68, 24, -122, "diorite_wall")
    g.fill(68, 24, -158, 68, 24, -122, "diorite_wall")

    # EXACT 28 TALL GILDED PERIMETER COLUMNS (28根沥粉贴金大廊柱, Y=16..30!)
    # 10 along North wall (Z=-158) + 10 along South edge (Z=-129) + 4 along West (X=-68) + 4 along East (X=+68) = 28!
    banquet_cols = (
        [(x, -158) for x in (-60, -47, -34, -21, -8, 8, 21, 34, 47, 60)]
        + [(x, -129) for x in (-60, -47, -34, -21, -12, 12, 21, 34, 47, 60)]
        + [(-68, z) for z in (-152, -145, -138, -132)]
        + [(68, z) for z in (-152, -145, -138, -132)]
    )
    for cx, cz in banquet_cols:
        g.draw_monumental_column(
            cx=cx,
            cz=cz,
            y_base=16,
            y_top=30,
            radius=0.85,
            shaft_blk="smooth_sandstone",
            flute_blk="gold_block",
            base_blk="polished_granite",
            capital_blk="gold_block",
            gold_accent=True,
        )

    # NORTH CEREMONIAL BANQUET MUSIC & TOAST STAGE (宴会厅礼台, X=-16..+16, Z=-162..-152, Y=16..17)
    g.fill(-16, 16, -161, 16, 16, -153, "dark_oak_planks")
    g.fill(-15, 17, -160, 15, 17, -154, "red_carpet")
    # Stage backdrop crimson velvet curtain + National Emblem!
    g.fill(-16, 17, -162, 16, 28, -162, "red_wool")
    g.fill(-16, 28, -161, 16, 28, -161, "gold_block")
    g.draw_national_emblem(cx=0, cy=23, cz=-161, facing="south", radius=3)
    # Concert Grand Piano (left stage) + Traditional Golden Chinese Chime Bells (编钟, right stage) + Toast Podium!
    g.fill(-12, 17, -158, -9, 17, -156, "black_concrete")
    g.set_block(-10, 18, -156, "white_carpet")  # piano keys!
    g.fill(8, 17, -158, 13, 20, -158, "dark_oak_fence")  # chime bell rack
    for bx in range(9, 13):
        g.set_block(bx, 19, -158, "bell[attachment=ceiling,facing=south]")
    g.set_block(0, 17, -154, "lectern[facing=south,has_book=true]")

    # GRAND STATE BANQUET SEATING GRID (5,000人国宴圆桌阵!)
    # Grand Head Table (主宾大圆桌) right in front of Stage at (0, -144)!
    _draw_round_banquet_table(g, 0, -144, y_floor=15, radius=3, head_table=True)
    # Symmetrical wings of gleaming Round White-Linen State Banquet Tables!
    for tx in (-56, -44, -32, -20, 20, 32, 44, 56):
        for tz in (-150, -138):
            _draw_round_banquet_table(g, tx, tz, y_floor=15, radius=2, head_table=False)

    # MAGNIFICENT BANQUET HALL CEILING: COLORFUL GILDED COFFERED CAISSONS (彩色点金藻井)
    # + COLOSSAL MULTI-RING CRYSTAL FLORAL CEILING CHANDELIER (巨型水晶吸顶大花灯)!
    g.fill(-76, 31, -162, 76, 31, -120, "smooth_sandstone")
    for x in range(-68, 69):
        for z in range(-158, -128):
            # Geometric gilded coffered checkerboard caissons in cream, gold & turquoise!
            if (x % 8 == 0) or (z % 8 == 0):
                g.set_block(x, 30, z, "gold_block")
            elif (x % 8 in (1, 7)) or (z % 8 in (1, 7)):
                g.set_block(x, 30, z, "dark_prismarine")
            else:
                g.set_block(x, 31, z, "white_terracotta" if (x + z) % 2 == 0 else "yellow_terracotta")

    # Colossal Center Crystal Ceiling Flower Chandelier (radius 7m centered at X=0, Z=-144, Y=30!)
    for dx in range(-7, 8):
        for dz in range(-7, 8):
            d = math.hypot(dx, dz)
            if d <= 7.2:
                ang = math.atan2(dz, dx)
                petal = math.cos(ang * 8.0)
                if d <= 2.2:
                    g.set_block(dx, 29, -144 + dz, "ochre_froglight")
                    g.set_block(dx, 28, -144 + dz, "white_stained_glass")
                elif d <= 4.8:
                    blk = "sea_lantern" if petal > 0.0 else "gold_block"
                    g.set_block(dx, 30, -144 + dz, blk)
                    if petal > 0.4:
                        g.set_block(dx, 29, -144 + dz, "white_stained_glass")
                else:
                    if petal > 0.25:
                        g.set_block(dx, 30, -144 + dz, "ochre_froglight")
                    else:
                        g.set_block(dx, 30, -144 + dz, "gold_block")

    # 8 Flanking Crystal Chandeliers across the East & West Banquet Hall wings!
    for lx in (-50, -30, 30, 50):
        for lz in (-150, -138):
            g.draw_crystal_chandelier(lx, lz, y_ceiling=30, drop=3, radius=2, style="crystal")

    # Banquet Hall plaque facing guests entering from Welcome Hall!
    g.add_text_display(0.5, 27.0, -129.0, 0.0, "国家宴会厅", color="#FFE45E", scale_x=3.2, scale_y=3.2, background=0xE0600808)
