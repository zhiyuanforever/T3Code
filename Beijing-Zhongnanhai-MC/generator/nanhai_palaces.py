"""
1:1 Scale Southern & Nanhai Architectural Masterpieces (with Complete Walkable Furnished Interiors!):
1. 新华门 (Xinhuamen / 宝月楼) — 7-bay 2-story Yellow-Green Juanpeng Gate, 3 vaulted arches,
   stone lions, curved Eight-Character Red Walls, 2F viewing gallery & grand "为人民服务" Red Screen Wall!
2. 瀛台岛全套皇家宫殿群 (Yingtai Island) — 80m 7-Arch Marble Yingtai Bridge, Xiangluan Gate &
   2-story curving wing galleries (翔鸾阁/延楼), Hanyuan Hall & Penglai Pavilion (涵元殿/蓬莱阁 "屋包山"),
   Zaoyun Lou & Qisi Lou (藻韵楼/绮思楼), Xiangyi Hall (香扆殿), Butong Study (补桐书屋),
   Chunming Lou (春明楼), and Yingxun Double-Eave Octagonal Pavilion (迎薰亭)!
3. 勤政殿 & 德昌门 (Qinzheng Hall Complex) on the Central Dividing Embankment!
4. 怀仁堂 (Huairentang) — 58m x 48m 2-Story Chinese Palace Grand Auditorium with sloped seating,
   crimson-curtained stage, presidium table & 2F horseshoe balcony!
5. 丰泽园 (颐年堂 Council Hall + 菊香书屋 Traditional Siheyuan + 春耦斋 Square-Pyramid Pavilion in Lotus Moat)!
6. 静谷假山园林 (Jinggu Taihu Stone Rockeries, Walkable Grotto Caves, Waterfall & 静谷轩 Scholar Pavilion)!
"""

from __future__ import annotations

import math

from palace_arch import (
    build_caisson_ceiling,
    build_chinese_roof,
    build_covered_corridor,
    build_imperial_hall,
    build_marble_platform,
    build_octagonal_pavilion_roof,
    furnish_grand_auditorium,
    furnish_imperial_throne_banquet_hall,
    furnish_scholar_study_and_council,
)
from terrain_lakes import _build_marble_arch_bridge, _plant_pine_or_willow
from world_grid import WorldGrid


def build_xinhuamen_and_screen_wall(g: WorldGrid) -> None:
    """
    Build 1:1 Xinhuamen (新华门 / 原宝月楼) recessed authentically at (-20, +489) behind West Chang'an Ave:
    - 7-bay 2-story palace gatehouse (41m wide x 13m deep) with 黄琉璃瓦绿剪边卷棚歇山顶
    - 3 grand vaulted crimson archways with gilded nail-studded open doors & marble guardian lions
    - Symmetrical sweeping crimson Eight-Character Walls (八字红墙) joining seamlessly to Z=495 Red Wall!
    - Walkable 2nd Floor Baoyuelou viewing gallery with stairs & rosewood furniture
    - High-res 33m Grand "为人民服务" Red Screen Wall (大红影壁) at (-20, +462) straight inside the gate!
    """
    print("  [Nanhai 1/6] Building 1:1 Xinhuamen (新华门/宝月楼) & '为人民服务' Screen Wall...")
    cx, cz = -20, 489
    hw, hd = 20, 6  # 41m x 13m exact 1:1 7-bay x 2-zhang proportion!

    # Grand White-Marble Forecourt Plaza in front of Xinhuamen (Z = 490..518, X = -72..+32)
    g.fill(-72, 0, 490, 32, 0, 518, "smooth_quartz")
    g.fill(-70, 0, 492, 30, 0, 516, "polished_diorite")
    # Central ceremonial marble carpet walkway from Chang'an Ave straight through Xinhuamen to Screen Wall!
    g.fill(cx - 8, 0, 464, cx + 8, 0, 518, "smooth_quartz")
    for z in range(466, 518, 4):
        g.fill(cx - 7, 0, z, cx + 7, 0, z, "quartz_bricks")

    # 1. Ground Floor Masonry & 3 Grand Vaulted Imperial Archways (Y = 1..7)
    x0, x1 = cx - hw, cx + hw
    z0, z1 = cz - hd, cz + hd
    g.fill(x0, 1, z0, x1, 7, z1, "red_terracotta")
    g.fill(x0, 1, z0, x1, 1, z1, "smooth_quartz")  # Marble stone base
    # Carve 3 majestic vaulted passageways (Center main arch width 7, flanking arches width 5)
    for ax_c, ahw in [(cx, 3), (cx - 10, 2), (cx + 10, 2)]:
        g.fill(ax_c - ahw, 1, z0, ax_c + ahw, 5, z1, "air")
        g.fill(ax_c - ahw + 1, 6, z0, ax_c + ahw - 1, 6, z1, "air")
        # Vaulted stone arch trim on south and north facades
        g.set_block(ax_c - ahw, 5, z1, "smooth_quartz_stairs[facing=west,half=top]")
        g.set_block(ax_c + ahw, 5, z1, "smooth_quartz_stairs[facing=east,half=top]")
        g.set_block(ax_c - ahw, 5, z0, "smooth_quartz_stairs[facing=west,half=top]")
        g.set_block(ax_c + ahw, 5, z0, "smooth_quartz_stairs[facing=east,half=top]")
        # Heavy open crimson-and-gold studded palace doors recessed against inner arch jambs!
        g.fill(ax_c - ahw, 1, cz - 1, ax_c - ahw, 4, cz + 1, "crimson_planks")
        g.set_block(ax_c - ahw, 2, cz, "gold_block")
        g.set_block(ax_c - ahw, 3, cz, "gold_block")
        g.fill(ax_c + ahw, 1, cz - 1, ax_c + ahw, 4, cz + 1, "crimson_planks")
        g.set_block(ax_c + ahw, 2, cz, "gold_block")
        g.set_block(ax_c + ahw, 3, cz, "gold_block")
        # Hanging crimson palace lantern inside each vault ceiling
        g.set_block(ax_c, 6, cz, "ochre_froglight")
        g.set_block(ax_c, 5, cz, "lantern[hanging=true]")

    # Flanking Ground-Floor Guard & Reception Rooms inside East & West End Bays (walkable!)
    for side_x0, side_x1 in [(x0 + 1, cx - 14), (cx + 14, x1 - 1)]:
        g.fill(side_x0, 1, z0 + 1, side_x1, 5, z1 - 1, "air")
        g.fill(side_x0, 1, z0 + 1, side_x1, 1, z1 - 1, "polished_deepslate")
        # Doorway into side room from North side
        mid_sx = (side_x0 + side_x1) // 2
        g.fill(mid_sx - 1, 1, z0, mid_sx + 1, 3, z0, "air")
        g.set_block(mid_sx, 2, cz, "dark_oak_slab[type=top]")
        g.set_block(mid_sx, 3, cz, "lantern")

    # Intermediate Glazed Eave Waist Skirt (黄琉璃绿剪边腰檐, Y = 7..8)
    g.fill(x0 - 2, 7, z0 - 2, x1 + 2, 7, z0 - 2, "dark_prismarine")
    g.fill(x0 - 2, 7, z1 + 2, x1 + 2, 7, z1 + 2, "dark_prismarine")
    g.fill(x0 - 1, 8, z0 - 1, x1 + 1, 8, z0 - 1, "bamboo_stairs[facing=south]")
    g.fill(x0 - 1, 8, z1 + 1, x1 + 1, 8, z1 + 1, "bamboo_stairs[facing=north]")
    g.fill(x0 - 2, 7, z0 - 2, x0 - 2, 7, z1 + 2, "dark_prismarine")
    g.fill(x1 + 2, 7, z0 - 2, x1 + 2, 7, z1 + 2, "dark_prismarine")
    g.fill(x0 - 1, 8, z0 - 1, x0 - 1, 8, z1 + 1, "bamboo_stairs[facing=east]")
    g.fill(x1 + 1, 8, z0 - 1, x1 + 1, 8, z1 + 1, "bamboo_stairs[facing=west]")

    # 2. Second Floor: Historic Baoyuelou Pavilion Gallery (宝月楼二层, Y = 8..15)
    y2 = 8
    g.fill(x0, y2, z0, x1, y2, z1, "dark_oak_planks")
    g.fill(x0, y2 + 1, z0, x1, y2 + 6, z1, "air")
    # Outer scarlet 7-bay gallery colonnade + carved lattice windows + red balcony balustrades
    for x in range(x0, x1 + 1):
        is_col = (x == x0 or x == x1 or (x - x0) % 5 == 0)
        for zf in (z0, z1):
            if is_col:
                g.fill(x, y2 + 1, zf, x, y2 + 5, zf, "crimson_hyphae")
            else:
                g.set_block(x, y2 + 1, zf, "crimson_planks")
                g.fill(x, y2 + 2, zf, x, y2 + 4, zf, "yellow_stained_glass_pane")
                g.set_block(x, y2 + 5, zf, "cyan_terracotta")
    for z in range(z0, z1 + 1):
        for xf in (x0, x1):
            if z in (z0, z1, cz):
                g.fill(xf, y2 + 1, z, xf, y2 + 5, z, "crimson_hyphae")
            else:
                g.fill(xf, y2 + 1, z, xf, y2 + 4, z, "red_terracotta")
                g.set_block(xf, y2 + 5, z, "cyan_terracotta")
    # HeXi painted beam frieze (Y = y2+6)
    g.fill_hollow_box(x0, y2 + 6, z0, x1, y2 + 6, z1, "warped_planks")
    # Iconic "新华门" Golden Plaque centered on South 2F Eave!
    g.fill(cx - 3, y2 + 4, z1 + 1, cx + 3, y2 + 6, z1 + 1, "blue_concrete")
    g.fill(cx - 2, y2 + 5, z1 + 1, cx + 2, y2 + 5, z1 + 1, "gold_block")
    # Hanging big red lanterns flanking Xinhuamen arches on South facade!
    for lx in (cx - 14, cx - 5, cx + 5, cx + 14):
        g.set_block(lx, 6, z1 + 1, "chain")
        g.set_block(lx, 5, z1 + 1, "red_stained_glass")
        g.set_block(lx, 4, z1 + 1, "ochre_froglight")

    # Interior wooden staircase from East ground room up to 2F Baoyuelou Gallery!
    for step in range(8):
        g.fill(x1 - 3, 1 + step, cz - 4 + step, x1 - 2, 1 + step, cz - 4 + step, "dark_oak_stairs[facing=south]")
        g.fill(x1 - 3, 2 + step, cz - 4 + step, x1 - 2, 5 + step, cz - 4 + step, "air")
    g.fill(x1 - 3, y2, cz - 4, x1 - 2, y2, cz + 3, "air")

    # Furnish 2F Baoyuelou Gallery (historic imperial viewing room facing Nanhai & Yingtai!)
    g.fill(cx - 12, y2 + 1, cz - 2, cx + 12, y2 + 1, cz + 2, "red_carpet")
    for ox in (-10, -5, 0, 5, 10):
        g.set_block(cx + ox, y2 + 1, cz, "dark_oak_slab[type=top]")
        g.set_block(cx + ox, y2 + 2, cz, "flower_pot" if ox % 2 == 0 else "lantern")
        g.set_block(cx + ox - 1, y2 + 1, cz, "spruce_stairs[facing=east]")
        g.set_block(cx + ox + 1, y2 + 1, cz, "spruce_stairs[facing=west]")
    build_caisson_ceiling(g, cx, cz, y2 + 6, hw - 1, hd - 1, imperial_gold=True)

    # Authentic Yellow-Glazed Green-Trimmed Juanpeng Xieshan Roof (黄琉璃瓦绿剪边卷棚歇山顶!)
    build_chinese_roof(
        g, x0, z0, x1, z1, y_eave=y2 + 7,
        style="juanpeng", color="yellow_green", overhang=3, ridge_axis="x",
    )

    # 3. Sculpted White-Marble Guardian Lions (石狮) on Carved Pedestals outside Xinhuamen!
    for sx in (cx - 7, cx + 7):
        sz = z1 + 5
        g.fill(sx - 1, 1, sz - 1, sx + 1, 2, sz + 1, "smooth_quartz")
        g.fill(sx - 1, 2, sz - 1, sx + 1, 2, sz + 1, "chiseled_quartz_block")
        g.set_block(sx, 3, sz, "polished_diorite")
        g.set_block(sx, 4, sz, "smooth_quartz")
        g.set_block(sx, 3, sz - 1, "smooth_quartz_stairs[facing=south]")
        g.set_block(sx, 5, sz, "smooth_quartz_slab[type=bottom]")

    # 4. Symmetrical Sweeping Crimson Eight-Character Walls (八字红墙) joining Xinhuamen (Z=489) seamlessly to Z=495 Red Wall!
    for side in (-1, 1):
        for i in range(29):
            wx = (x0 - 1 - i) if side == -1 else (x1 + 1 + i)
            wz = cz + int(round(i * (6.0 / 28.0)))  # Sweeps cleanly from Z=489 -> Z=495!
            g.fill(wx, 1, wz - 1, wx, 1, wz + 1, "stone_bricks")
            g.fill(wx, 2, wz - 1, wx, 5, wz + 1, "red_terracotta")
            # Iconic White-on-Red Slogan Plaque Strip inlaid on South face!
            if 4 <= i <= 24:
                g.set_block(wx, 4, wz + 1, "white_concrete" if i % 2 == 0 else "red_concrete")
                g.set_block(wx, 3, wz + 1, "red_concrete")
            # Glazed golden-green wall cap
            g.fill(wx, 6, wz - 2, wx, 6, wz + 2, "bamboo_planks")
            g.set_block(wx, 6, wz + 2, "dark_prismarine")
            g.set_block(wx, 6, wz - 2, "dark_prismarine")
            g.set_block(wx, 7, wz, "yellow_concrete")

    # 5. Grand Inner Red Screen Wall ("为人民服务"大红琉璃影壁 at (-20, +462), 33m wide x 10m tall!)
    sw_z = 462
    sw_hw = 16
    # White marble Sumeru base & ornamental flowerbed apron
    g.fill(cx - sw_hw - 2, 0, sw_z - 3, cx + sw_hw + 2, 0, sw_z + 3, "smooth_quartz")
    g.fill(cx - sw_hw - 1, 1, sw_z - 1, cx + sw_hw + 1, 2, sw_z + 1, "chiseled_quartz_block")
    # Lush red/gold flowers in marble apron before screen wall
    for fx in range(cx - sw_hw + 1, cx + sw_hw):
        g.set_block(fx, 1, sw_z + 2, "red_tulip" if fx % 2 == 0 else "dandelion")
    # Deep crimson glazed brick screen body (Y = 3..8)
    g.fill(cx - sw_hw, 3, sw_z - 1, cx + sw_hw, 8, sw_z + 1, "red_concrete")
    # Gold frame border on south face (z = sw_z + 1)
    g.fill_hollow_box(cx - sw_hw + 1, 3, sw_z + 1, cx + sw_hw - 1, 8, sw_z + 1, "gold_block")
    # Crisp Stylized 5x5 Pixel Calligraphy for "为 人 民 服 务" glowing in gold & froglight!
    glyphs = [
        # 为
        [".X.X.", "XXXXX", "..X.X", ".X..X", "X..XX"],
        # 人
        ["..X..", "..X..", ".X.X.", ".X.X.", "X...X"],
        # 民
        ["XXXXX", "X...X", "XXXXX", "X..X.", "X...X"],
        # 服
        ["XX.XX", "X.XX.", "XX.XX", "X.X.X", "X.X.X"],
        # 务
        [".X...", "XXXXX", "..X..", ".XXX.", "X..X."],
    ]
    for idx_g, glyph in enumerate(glyphs):
        gx0 = cx - 13 + idx_g * 6
        for r_i, row in enumerate(glyph):
            for c_i, ch in enumerate(row):
                if ch == "X":
                    g.set_block(gx0 + c_i, 7 - r_i, sw_z + 1, "ochre_froglight" if (r_i + c_i) % 2 == 0 else "gold_block")
    # Glazed yellow-with-green-trim screen roof eaves (Y = 9..11)
    g.fill(cx - sw_hw - 2, 9, sw_z - 2, cx + sw_hw + 2, 9, sw_z + 2, "dark_prismarine")
    g.fill(cx - sw_hw - 1, 10, sw_z - 1, cx + sw_hw + 1, 10, sw_z + 1, "bamboo_planks")
    g.fill(cx - sw_hw, 11, sw_z, cx + sw_hw, 11, sw_z, "yellow_concrete")
    g.set_block(cx - sw_hw, 12, sw_z, "gold_block")
    g.set_block(cx + sw_hw, 12, sw_z, "gold_block")
    # Uplighting lanterns & flanking ancient imperial cypresses!
    for lx in (cx - 12, cx - 6, cx, cx + 6, cx + 12):
        g.set_block(lx, 1, sw_z + 3, "ochre_froglight")
    for px in (cx - 21, cx + 21):
        _plant_pine_or_willow(g, px, 1, sw_z, kind="pine")


def build_yingtai_island_palaces(g: WorldGrid) -> None:
    """
    Build the Complete 1:1 Yingtai Island Imperial Palace Complex (瀛台岛) on Nanhai (X=88, Z=204..396):
    - 80m White-Marble 7-Arch Yingtai Bridge (瀛台桥, X=88, Z=122..205)
    - 翔鸾阁 (2-Story 7-Bay Gatehouse) + Curved Double-Story Wing Galleries (东西延楼)
    - 涵元殿 & 蓬莱阁 (Main Palace on Terraced Hilltop — North 1F, South 2F "屋包山"!)
    - 藻韵楼 (East Wing) & 绮思楼 (West Wing)
    - 香扆殿 (South Lakeside Hall), 补桐书屋 (Guangxu's Study) & 春明楼 (West Garden Hall)
    - 迎薰亭 (Double-Eave Octagonal Pavilion overlooking Southern Nanhai & Xinhuamen!)
    """
    print("  [Nanhai 2/6] Building 1:1 Yingtai Island Palaces (瀛台桥/翔鸾阁/涵元殿/蓬莱阁/香扆殿/迎薰亭)...")
    cx = 88

    # 1. Iconic 80-meter White-Marble 7-Arch Yingtai Bridge (Z = 123..204)
    _build_marble_arch_bridge(g, 123, 204, cx, axis="z", width=9, arches=7, y_deck=2)

    # Paved imperial stone avenue & grand terraced stairways along Yingtai Central Axis (X = 88)
    g.fill(cx - 5, 0, 205, cx + 5, 0, 215, "smooth_quartz")

    # 2. 翔鸾阁 (Xiangluan Pavilion — 2-Story 7-Bay North Gatehouse at (88, 224))
    xl = build_imperial_hall(
        g, cx=cx, cz=224, y_ground=0, half_w=17, half_d=7, wall_h=6, platform_h=2,
        roof_style="xieshan", roof_color="yellow", two_story=True,
        wall_style="imperial_red", front_side="north", stair_sides=("north", "south"),
        has_dragon_ramp=True, ridge_axis="x",
    )
    # Furnish 翔鸾阁 1F ceremonial foyer & 2F viewing gallery with antique standing clocks!
    y1 = xl["y_floor"] + 1
    g.fill(cx - 2, y1, xl["z0"] + 1, cx + 2, y1, xl["z1"] - 1, "red_carpet")
    for side in (-1, 1):
        # Historic antique standing clocks & reception chairs
        g.fill(cx + side * 8, y1, 224, cx + side * 8, y1 + 3, 224, "dark_oak_planks")
        g.set_block(cx + side * 8, y1 + 3, 225, "gold_block")
        g.set_block(cx + side * 12, y1, 224, "spruce_stairs[facing=west]" if side == 1 else "spruce_stairs[facing=east]")
        g.set_block(cx + side * 11, y1, 224, "dark_oak_slab[type=top]")
    y2 = xl["y_floor2"] + 1
    g.fill(cx - 10, y2, 223, cx + 10, y2, 225, "yellow_carpet")
    for ox in (-8, 0, 8):
        g.set_block(cx + ox, y2, 224, "dark_oak_slab[type=top]")
        g.set_block(cx + ox, y2 + 1, 224, "decorated_pot")

    # Twin Embracing Cloistered Wing Galleries (东西延楼) framing the courtyard south of Xiangluan!
    build_covered_corridor(g, cx - 34, 226, cx - 19, 226, y_floor=1, roof_color="yellow")
    build_covered_corridor(g, cx + 19, 226, cx + 34, 226, y_floor=1, roof_color="yellow")
    build_covered_corridor(g, cx - 34, 226, cx - 34, 265, y_floor=1, roof_color="yellow")
    build_covered_corridor(g, cx + 34, 226, cx + 34, 265, y_floor=1, roof_color="yellow")

    # Grand Marble Staircase ascending the Yingtai hilltop from Xiangluan Courtyard (Y=0) to Hanyuan Terrace (Y=4)!
    for step in range(4):
        sz = 240 + step * 2
        g.fill(cx - 6, 0, sz, cx + 6, step + 1, sz + 1, "smooth_quartz")
        g.fill(cx - 5, step + 1, sz, cx + 5, step + 1, sz, "smooth_quartz_stairs[facing=south]")
    g.fill(cx - 26, 4, 248, cx + 26, 4, 286, "polished_diorite")

    # 3. 涵元殿 & 蓬莱阁 (Hanyuan Hall — Main Palace of Yingtai, at (88, 276)!)
    # Authentic "屋包山" terraced 2-level design:
    # Lower South Waterfront Level = 蓬莱阁 (Y = 0..5, open South facade overlooking Nanhai!)
    g.fill(cx - 19, 0, 278, cx + 19, 5, 294, "red_terracotta")
    g.fill(cx - 17, 1, 279, cx + 17, 4, 293, "air")
    g.fill(cx - 18, 0, 279, cx + 18, 0, 294, "polished_deepslate")
    # Panoramic south lattice windows & open archways on 蓬莱阁 lower level!
    for x in range(cx - 17, cx + 18):
        if (x - cx) % 4 == 0:
            g.fill(x, 1, 294, x, 4, 294, "crimson_hyphae")
        elif abs(x - cx) <= 2:
            g.fill(x, 1, 294, x, 3, 294, "air")
        else:
            g.fill(x, 2, 294, x, 3, 294, "yellow_stained_glass_pane")
    # Furnish 蓬莱阁 lower lakeside dining gallery!
    g.fill(cx - 10, 1, 286, cx + 10, 1, 286, "dark_oak_planks")
    g.fill(cx - 10, 2, 286, cx + 10, 2, 286, "white_carpet")
    for tx in range(cx - 8, cx + 9, 2):
        g.set_block(tx, 1, 285, "crimson_stairs[facing=south]")
        g.set_block(tx, 1, 287, "crimson_stairs[facing=north]")
    for lx in (cx - 12, cx, cx + 12):
        g.set_block(lx, 4, 286, "ochre_froglight")

    # Upper Main Palace = 涵元殿 (resting on hilltop Y=4, double-eave golden glazed Xieshan roof!)
    hy = build_imperial_hall(
        g, cx=cx, cz=274, y_ground=4, half_w=17, half_d=10, wall_h=7, platform_h=2,
        roof_style="xieshan", roof_color="yellow", double_eave=True,
        wall_style="imperial_red", front_side="north", stair_sides=("north", "south"),
        has_dragon_ramp=True, ridge_axis="x",
    )
    furnish_imperial_throne_banquet_hall(g, hy, facing="south")

    # 4. 藻韵楼 (East Wing, (128, 282)) & 绮思楼 (West Wing, (48, 282)) — 2-Story Flanking Palaces!
    zy = build_imperial_hall(
        g, cx=cx + 40, cz=282, y_ground=1, half_w=8, half_d=14, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow", two_story=True,
        wall_style="imperial_red", front_side="west", stair_sides=("west",),
        has_dragon_ramp=False, ridge_axis="z",
    )
    furnish_scholar_study_and_council(g, zy, mode="study")

    qs = build_imperial_hall(
        g, cx=cx - 40, cz=282, y_ground=1, half_w=8, half_d=14, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow", two_story=True,
        wall_style="imperial_red", front_side="east", stair_sides=("east",),
        has_dragon_ramp=False, ridge_axis="z",
    )
    furnish_scholar_study_and_council(g, qs, mode="council")

    # 5. 香扆殿 (Xiangyi Lakeside Hall at (88, 330)) + 补桐书屋 (East, (124, 336)) + 春明楼 (West, (52, 336))
    xy = build_imperial_hall(
        g, cx=cx, cz=330, y_ground=0, half_w=15, half_d=9, wall_h=6, platform_h=2,
        roof_style="juanpeng", roof_color="yellow_green",
        wall_style="imperial_red", front_side="south", stair_sides=("north", "south"),
        has_dragon_ramp=True, ridge_axis="x",
    )
    furnish_imperial_throne_banquet_hall(g, xy, facing="south")

    bt = build_imperial_hall(
        g, cx=cx + 36, cz=336, y_ground=0, half_w=10, half_d=7, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="west", stair_sides=("west", "south"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, bt, mode="study")

    cm = build_imperial_hall(
        g, cx=cx - 36, cz=336, y_ground=0, half_w=10, half_d=7, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="grey", two_story=True,
        wall_style="grey_courtyard", front_side="east", stair_sides=("east", "south"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, cm, mode="study")

    # 6. 迎薰亭 (Yingxun Double-Eave Octagonal Lakeside Pavilion at Southern Tip (88, 376)!)
    tx, tz = cx, 376
    g.draw_cylinder(tx, tz, 0, 2, 10.0, "smooth_quartz")
    g.draw_cylinder(tx, tz, 2, 2, 9.0, "polished_diorite")
    g.draw_cylinder(tx, tz, 3, 3, 10.0, "diorite_wall", r_inner=9.2)
    # Clear north steps down to Xiangyi garden
    g.fill(tx - 2, 1, tz - 11, tx + 2, 2, tz - 9, "smooth_quartz")
    g.fill(tx - 2, 3, tz - 10, tx + 2, 4, tz - 9, "air")
    # 8 Crimson Octagonal Pavilion Columns + Hanging Lanterns
    for k in range(8):
        ang = math.radians(k * 45 + 22.5)
        px = int(round(tx + math.cos(ang) * 7.5))
        pz = int(round(tz + math.sin(ang) * 7.5))
        g.fill(px, 3, pz, px, 8, pz, "crimson_hyphae")
        lx = int(round(tx + math.cos(ang) * 6.0))
        lz = int(round(tz + math.sin(ang) * 6.0))
        g.set_block(lx, 7, lz, "lantern[hanging=true]")
    # Carved marble round viewing table & 4 stone stools inside Yingxun Pavilion!
    g.set_block(tx, 3, tz, "quartz_pillar")
    g.fill(tx - 1, 4, tz - 1, tx + 1, 4, tz + 1, "smooth_quartz_slab[type=bottom]")
    g.set_block(tx, 5, tz, "potted_blue_orchid")
    for dx, dz in [(2, 0), (-2, 0), (0, 2), (0, -2)]:
        g.set_block(tx + dx, 3, tz + dz, "smooth_quartz_slab[type=bottom]")
    build_octagonal_pavilion_roof(g, tx, tz, y_eave=9, radius=10.5, color="yellow", double_eave=True)


def build_qinzheng_hall(g: WorldGrid) -> None:
    """
    Build 1:1 Qinzheng Hall & Dechang Gate (勤政殿与德昌门) at (-52, +92)
    straddling the central embankment separating Zhonghai & Nanhai!
    """
    print("  [Nanhai 3/6] Building 1:1 Qinzheng Hall & Dechang Gate (勤政殿/德昌门)...")
    # Courtyard enclosure wall
    g.fill(-84, 0, 74, -20, 0, 122, "polished_diorite")
    qz = build_imperial_hall(
        g, cx=-52, cz=90, y_ground=0, half_w=17, half_d=10, wall_h=7, platform_h=2,
        roof_style="xieshan", roof_color="yellow", double_eave=True,
        wall_style="imperial_red", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=True, ridge_axis="x",
    )
    furnish_imperial_throne_banquet_hall(g, qz, facing="south")
    # Dechang Gatehouse (德昌门) on southern embankment edge (-52, 117)
    build_imperial_hall(
        g, cx=-52, cz=117, y_ground=0, half_w=10, half_d=4, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="yellow_green",
        wall_style="imperial_red", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x",
    )


def build_huairentang(g: WorldGrid) -> None:
    """
    Build 1:1 Huairentang (怀仁堂 — Iconic 1952 Chinese-Style 2-Story Grand Assembly Hall)
    at (-255, +255), 54m wide x 44m deep, with grand ceremonial forecourt & full walkable auditorium!
    """
    print("  [Nanhai 4/6] Building 1:1 Huairentang Grand Auditorium (怀仁堂大礼堂及舞台观众厅)...")
    cx, cz = -255, 255

    # Spacious Ceremonial Forecourt Plaza south of Huairentang (Z = 280..318, X = -295..-215)
    g.fill(cx - 38, 0, cz + 24, cx + 38, 0, cz + 60, "smooth_quartz")
    g.fill(cx - 36, 0, cz + 26, cx + 36, 0, cz + 58, "polished_diorite")
    # Central ceremonial granite driveway & decorative floral beds
    g.fill(cx - 10, 0, cz + 24, cx + 10, 0, cz + 60, "smooth_quartz")
    for side in (-1, 1):
        g.fill(cx + side * 22 - 8, 0, cz + 36, cx + side * 22 + 8, 0, cz + 50, "grass_block")
        for fx in range(cx + side * 22 - 6, cx + side * 22 + 7, 2):
            g.set_block(fx, 1, cz + 43, "red_tulip" if fx % 4 == 0 else "dandelion")
        _plant_pine_or_willow(g, cx + side * 30, 1, cz + 43, kind="pine")

    # Main Monumental 2-Story Chinese Palace Auditorium (54m x 44m, yellow-with-green glazed trim!)
    hr = build_imperial_hall(
        g, cx=cx, cz=cz, y_ground=0, half_w=24, half_d=19, wall_h=7, platform_h=3,
        roof_style="xieshan", roof_color="yellow_green", two_story=True,
        wall_style="imperial_red", front_side="south", stair_sides=("south", "east", "west"),
        has_dragon_ramp=True, ridge_axis="x",
    )
    furnish_grand_auditorium(g, hr)


def build_fengzeyuan_and_chunouzhai(g: WorldGrid) -> None:
    """
    Build 1:1 Fengzeyuan Imperial Courtyard Complex (丰泽园: 颐年堂 + 菊香书屋四合院)
    at (-205, 145..210) AND Chun'ouzhai (春耦斋) square-pyramid lotus-pond pavilion at (-295, 158)!
    """
    print("  [Nanhai 5/6] Building 1:1 Fengzeyuan (颐年堂/菊香书屋) & Chun'ouzhai (春耦斋)...")

    # --- 1. 丰泽园 (Fengzeyuan Courtyard Complex, X = -242..-168, Z = 132..216) ---
    # Classic Beijing grey-brick garden wall surrounding Fengzeyuan!
    g.fill(-240, 0, 134, -170, 0, 214, "smooth_stone")
    g.fill_hollow_box(-240, 1, 134, -170, 4, 214, "polished_andesite")
    g.fill_hollow_box(-240, 5, 134, -170, 5, 214, "deepslate_tiles")
    # Open ceremonial gate on East wall facing lake road & South wall facing Huairentang
    g.fill(-170, 1, 168, -170, 4, 174, "air")
    g.fill(-208, 1, 214, -202, 4, 214, "air")

    # 颐年堂 (Yiniantang — High-Level Council Hall at (-205, 152), grey-tile dignified Beijing palace!)
    yn = build_imperial_hall(
        g, cx=-205, cz=152, y_ground=0, half_w=16, half_d=9, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, yn, mode="council")

    # 菊香书屋 (Juxiang Study — Classic Beijing Siheyuan South of Yiniantang at (-205, 194)!)
    # Main North Hall (正房 — Library, Study & Residence)
    jx = build_imperial_hall(
        g, cx=-205, cz=194, y_ground=0, half_w=14, half_d=7, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, jx, mode="study")

    # East & West Side Wing Halls (东西厢房) + Cloistered Corridors (抄手游廊) framing the Chrysanthemum Courtyard!
    for side_x, face in [(-228, "east"), (-182, "west")]:
        wing = build_imperial_hall(
            g, cx=side_x, cz=174, y_ground=0, half_w=5, half_d=11, wall_h=4, platform_h=1,
            roof_style="yingshan", roof_color="grey",
            wall_style="grey_courtyard", front_side=face, stair_sides=(face,),
            has_dragon_ramp=False, ridge_axis="z",
        )
        furnish_scholar_study_and_council(g, wing, mode="study")
    build_covered_corridor(g, -226, 194, -220, 194, y_floor=1, roof_color="grey")
    build_covered_corridor(g, -190, 194, -184, 194, y_floor=1, roof_color="grey")

    # Courtyard Golden Chrysanthemums (菊花坛) & Ancient Cypresses inside Fengzeyuan!
    for fx, fz in [(-214, 174), (-196, 174)]:
        g.fill(fx - 3, 0, fz - 3, fx + 3, 0, fz + 3, "grass_block")
        for ox in range(-2, 3):
            for oz in range(-2, 3):
                if (ox + oz) % 2 == 0:
                    g.set_block(fx + ox, 1, fz + oz, "dandelion")
        _plant_pine_or_willow(g, fx, 1, fz, kind="pine")

    # --- 2. 春耦斋 (Chun'ouzhai — Square-Pyramid Grey-Tile Pavilion in Lotus Moat at (-295, 158)!) ---
    co_x, co_z = -295, 158
    # 4 White-Marble Footbridges crossing the surrounding Lotus Moat!
    _build_marble_arch_bridge(g, -278, -264, co_z, axis="x", width=5, arches=1, y_deck=1)
    _build_marble_arch_bridge(g, -326, -312, co_z, axis="x", width=5, arches=1, y_deck=1)
    _build_marble_arch_bridge(g, 126, 142, co_x, axis="z", width=5, arches=1, y_deck=1)
    _build_marble_arch_bridge(g, 174, 190, co_x, axis="z", width=5, arches=1, y_deck=1)

    co = build_imperial_hall(
        g, cx=co_x, cz=co_z, y_ground=0, half_w=11, half_d=11, wall_h=6, platform_h=1,
        roof_style="cuanjian", roof_color="grey",
        wall_style="grey_courtyard", front_side="east", stair_sides=("east", "west", "south", "north"),
        has_dragon_ramp=False,
    )
    furnish_scholar_study_and_council(g, co, mode="dance")


def build_jinggu_rockery_garden(g: WorldGrid) -> None:
    """
    Build 1:1 Jinggu Tranquil Rockery Valley (静谷) in SW Zhongnanhai (X = -365..-250, Z = 335..445):
    - Dramatic sculpted Taihu stone rockery peaks (Y = 0..13) with walkable stone grotto tunnels
    - Cascading rockery waterfall feeding a clear meandering garden stream & lotus pool
    - Bamboo grove, stone arch footbridge, and furnished 静谷轩 scholar pavilion with stone chess table!
    """
    print("  [Nanhai 6/6] Building 1:1 Jinggu Rockery Garden (静谷太湖石假山/溶洞/瀑布/静谷轩)...")
    x0, x1 = -368, -256
    z0, z1 = 336, 444

    # Serpentine tranquil stream & garden pool in center of Jinggu
    g.draw_cylinder(-312, 392, -3, -1, 16.0, "water")
    g.draw_cylinder(-312, 392, 0, 0, 16.0, "air")
    g.draw_cylinder(-312, 392, -4, -4, 16.0, "sand")
    # Decorative curved garden stone footbridge over pool
    for bx in range(-326, -298):
        t = (bx + 326) / 28.0
        arch = int(round(2.5 * math.sin(t * math.pi)))
        g.fill(bx, arch, 390, bx, arch, 394, "smooth_stone")
        g.set_block(bx, arch + 1, 390, "stone_brick_wall")
        g.set_block(bx, arch + 1, 394, "stone_brick_wall")

    # Sculpted Taihu Stone Rockery Peaks (太湖石假山峰群) ringing the north & west of the pool!
    rock_peaks = [
        (-342, 366, 15, 11),
        (-322, 358, 13, 12),
        (-296, 362, 12, 9),
        (-348, 395, 13, 10),
        (-284, 412, 11, 8),
    ]
    rock_blks = ["cobblestone", "mossy_cobblestone", "andesite", "stone", "tuff"]
    for p_idx, (rx, rz, rad, ph) in enumerate(rock_peaks):
        for oz in range(-rad, rad + 1):
            for ox in range(-rad, rad + 1):
                d = math.hypot(ox, oz)
                if d > rad:
                    continue
                # Craggy sculpted Taihu peak profile
                n = 1.0 - (d / rad) ** 1.3
                crag = 0.25 * math.sin(ox * 0.7 + p_idx) * math.cos(oz * 0.6)
                h = int(round(ph * max(0.0, n + crag)))
                for y in range(1, h + 1):
                    # Carve natural Taihu rock hollows & walkable grotto arch at base of main peak!
                    if p_idx == 0 and abs(ox) <= 2 and 1 <= y <= 4:
                        continue
                    g.set_block(rx + ox, y, rz + oz, rock_blks[(rx + ox + y * 3 + rz + oz) % len(rock_blks)])

    # Cascading Mountain Waterfall tumbling down Peak 1 (-322, 358) into Jinggu Pool!
    for step in range(11):
        g.fill(-323, 10 - step, 368 + step, -321, 11 - step, 369 + step, "water")

    # 静谷轩 (Jinggu Tranquil Scholar Pavilion at (-286, 384))
    jg = build_imperial_hall(
        g, cx=-286, cz=384, y_ground=0, half_w=9, half_d=7, wall_h=5, platform_h=1,
        roof_style="juanpeng", roof_color="grey",
        wall_style="grey_courtyard", front_side="west", stair_sides=("west", "south"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, jg, mode="study")
    # Outdoor stone Go/Chess table by the waterfall
    g.set_block(-304, 1, 380, "smooth_quartz")
    g.set_block(-304, 2, 380, "black_carpet")
    g.set_block(-305, 1, 380, "smooth_quartz_slab[type=bottom]")
    g.set_block(-303, 1, 380, "smooth_quartz_slab[type=bottom]")

    # Dense Bamboo Thickets & Imperial Pines inside Jinggu
    for bx, bz in [
        (-356, 418), (-352, 422), (-346, 424), (-338, 426), (-330, 424),
        (-354, 348), (-346, 344), (-308, 344), (-272, 356), (-268, 418),
    ]:
        for oy in range(1, 8):
            g.set_block(bx, oy, bz, "bamboo[leaves=large]" if oy >= 6 else "bamboo[leaves=small]")
        _plant_pine_or_willow(g, bx + 4, 1, bz + 3, kind="pine")
