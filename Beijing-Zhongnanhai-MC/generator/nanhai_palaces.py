"""
1:1 Scale Real-World Accurate Southern & Central-West Zhongnanhai Architectural Masterpieces
(with Complete Walkable Furnished Interiors & Crisp Golden/White text_display Calligraphic Plaques!):

1. 新华门 (Xinhuamen / 宝月楼, -20, +489):
   - 7-bay 2-story Yellow-Glazed Green-Trimmed Juanpeng Gate, 3 tall vaulted arches
   - Front White-Marble Flag Platform & Five-Star Red Flag (五星红旗) + Sculpted Stone Lions
   - Second-floor Golden National Emblem (国徽) + Blue-Gold "新 华 门" Plaque
   - Symmetrical Pure-Red Eight-Character Walls with real white-and-gold slogans:
     Left:  "伟大的中国共产党万岁！"
     Right: "战无不胜的毛泽东思想万岁！"
   - Pure Deep-Red Inner Screen Wall (纯正大红底，绝无金底!) at (-20, +469) with gleaming
     gold calligraphic "为 人 民 服 务" clearly visible straight through the central arch!
2. 瀛台岛全套皇家宫殿群 (Yingtai Island, X=88, Z=204..396) — 80m 7-Arch Marble Yingtai Bridge,
   翔鸾阁, 涵元殿/蓬莱阁 ("屋包山"), 藻韵楼, 绮思楼, 香扆殿, 补桐书屋, 春明楼 & 迎薰亭!
3. 勤政殿 & 德昌门 (-52, +92) on the Central Dividing Embankment!
4. 怀仁堂 (-215, +24) — ACCURATE real-world location: Middle-West shore of Zhonghai, NE of Fengzeyuan!
5. 丰泽园 (颐年堂 at -220, +192 & 菊香书屋 directly EAST of Yiniantang at -162, +192!)
   + 春耦斋 (-302, +154, NW of Fengzeyuan) + 静谷 (-308, +242, South of Chun'ouzhai & West of Fengzeyuan!)
6. 中南海游泳池馆 (-195, +318) & 居仁堂旧址纪念庭院 (-302, +370) along SW Nanhai shore!
"""

from __future__ import annotations

import math

from palace_arch import (
    build_caisson_ceiling,
    build_chinese_roof,
    build_covered_corridor,
    build_imperial_hall,
    build_octagonal_pavilion_roof,
    furnish_grand_auditorium,
    furnish_imperial_throne_banquet_hall,
    furnish_scholar_study_and_council,
)
from terrain_lakes import _build_marble_arch_bridge, _plant_pine_or_willow
from world_grid import WorldGrid


def build_xinhuamen_and_screen_wall(g: WorldGrid) -> None:
    """
    Build 100% Real-World Accurate 1:1 Xinhuamen (新华门 / 原宝月楼) at (-20, +489):
    - Pure Deep-Red Inner Screen Wall (大红底!) at Z=469 with crisp golden "为 人 民 服 务"
    - National Flagpole & Five-Star Red Flag at (-20, +504)
    - National Emblem + Blue-Gold "新 华 门" Plaque + Stone Lions
    - Symmetrical Pure-Red Eight-Character Walls with exact slogans!
    """
    print("  [Nanhai 1/6] Building 1:1 Xinhuamen (新华门/国旗/国徽/八字红墙标语/纯红底「为人民服务」影壁)...")
    cx, cz = -20, 489
    hw, hd = 20, 6  # 41m x 13m (7 bays x 2 zhang)

    # Grand White-Marble Forecourt Plaza in front of Xinhuamen (Z = 490..518, X = -72..+32)
    g.fill(-72, 0, 490, 32, 0, 518, "smooth_quartz")
    g.fill(-70, 0, 492, 30, 0, 516, "polished_diorite")
    # Ceremonial marble carpet walkway from Chang'an Ave straight through Xinhuamen to Screen Wall!
    g.fill(cx - 8, 0, 468, cx + 8, 0, 518, "smooth_quartz")
    for z in range(470, 518, 4):
        g.fill(cx - 7, 0, z, cx + 7, 0, z, "quartz_bricks")

    # 1. Ground Floor Masonry & 3 Tall Vaulted Imperial Archways (Y = 1..8)
    x0, x1 = cx - hw, cx + hw
    z0, z1 = cz - hd, cz + hd  # 483..495
    g.fill(x0, 1, z0, x1, 8, z1, "red_terracotta")
    g.fill(x0, 1, z0, x1, 1, z1, "smooth_quartz")  # Marble stone plinth
    # Carve 3 majestic vaulted passageways (Center arch width 7, clear height 6 so "为人民服务" is visible from outside!)
    for ax_c, ahw, arch_h in [(cx, 3, 6), (cx - 10, 2, 5), (cx + 10, 2, 5)]:
        g.fill(ax_c - ahw, 1, z0, ax_c + ahw, arch_h, z1, "air")
        g.fill(ax_c - ahw + 1, arch_h + 1, z0, ax_c + ahw - 1, arch_h + 1, z1, "air")
        # Crisp curved arch shoulders
        g.set_block(ax_c - ahw, arch_h, z1, "smooth_quartz_stairs[facing=west,half=top]")
        g.set_block(ax_c + ahw, arch_h, z1, "smooth_quartz_stairs[facing=east,half=top]")
        g.set_block(ax_c - ahw, arch_h, z0, "smooth_quartz_stairs[facing=west,half=top]")
        g.set_block(ax_c + ahw, arch_h, z0, "smooth_quartz_stairs[facing=east,half=top]")
        # Heavy open crimson-and-gold studded palace doors recessed inside jambs!
        g.fill(ax_c - ahw, 1, cz - 1, ax_c - ahw, 5, cz + 1, "crimson_planks")
        g.set_block(ax_c - ahw, 2, cz, "gold_block")
        g.set_block(ax_c - ahw, 4, cz, "gold_block")
        g.fill(ax_c + ahw, 1, cz - 1, ax_c + ahw, 5, cz + 1, "crimson_planks")
        g.set_block(ax_c + ahw, 2, cz, "gold_block")
        g.set_block(ax_c + ahw, 4, cz, "gold_block")
        # Hanging crimson palace lantern inside vault apex
        g.set_block(ax_c, arch_h + 1, cz, "ochre_froglight")
        g.set_block(ax_c, arch_h, cz, "lantern[hanging=true]")

    # Flanking Ground-Floor Guard & Reception Rooms inside East & West End Bays (walkable!)
    for side_x0, side_x1 in [(x0 + 1, cx - 14), (cx + 14, x1 - 1)]:
        g.fill(side_x0, 1, z0 + 1, side_x1, 6, z1 - 1, "air")
        g.fill(side_x0, 1, z0 + 1, side_x1, 1, z1 - 1, "polished_deepslate")
        mid_sx = (side_x0 + side_x1) // 2
        g.fill(mid_sx - 1, 1, z0, mid_sx + 1, 4, z0, "air")
        g.set_block(mid_sx, 2, cz, "dark_oak_slab[type=top]")
        g.set_block(mid_sx, 3, cz, "lantern")

    # Intermediate Glazed Eave Waist Skirt (黄琉璃绿剪边腰檐, Y = 8..9)
    g.fill(x0 - 2, 8, z0 - 2, x1 + 2, 8, z0 - 2, "dark_prismarine")
    g.fill(x0 - 2, 8, z1 + 2, x1 + 2, 8, z1 + 2, "dark_prismarine")
    g.fill(x0 - 1, 9, z0 - 1, x1 + 1, 9, z0 - 1, "bamboo_stairs[facing=south]")
    g.fill(x0 - 1, 9, z1 + 1, x1 + 1, 9, z1 + 1, "bamboo_stairs[facing=north]")
    g.fill(x0 - 2, 8, z0 - 2, x0 - 2, 8, z1 + 2, "dark_prismarine")
    g.fill(x1 + 2, 8, z0 - 2, x1 + 2, 8, z1 + 2, "dark_prismarine")
    g.fill(x0 - 1, 9, z0 - 1, x0 - 1, 9, z1 + 1, "bamboo_stairs[facing=east]")
    g.fill(x1 + 1, 9, z0 - 1, x1 + 1, 9, z1 + 1, "bamboo_stairs[facing=west]")

    # 2. Second Floor: Historic Baoyuelou Pavilion Gallery (宝月楼二层, Y = 9..16)
    y2 = 9
    g.fill(x0, y2, z0, x1, y2, z1, "dark_oak_planks")
    g.fill(x0, y2 + 1, z0, x1, y2 + 6, z1, "air")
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
    g.fill_hollow_box(x0, y2 + 6, z0, x1, y2 + 6, z1, "warped_planks")

    # REAL-WORLD EXACT VERTICAL ORDER:
    # 1. UPPER (2F upper eave center): Huge Golden National Emblem (金色国徽高悬二楼檐际正中!)
    g.fill(cx - 1, y2 + 4, z1 + 1, cx + 1, y2 + 6, z1 + 1, "red_concrete")
    g.set_block(cx, y2 + 5, z1 + 1, "gold_block")
    g.set_block(cx - 1, y2 + 4, z1 + 1, "gold_block")
    g.set_block(cx + 1, y2 + 4, z1 + 1, "gold_block")
    g.set_block(cx - 1, y2 + 6, z1 + 1, "gold_block")
    g.set_block(cx + 1, y2 + 6, z1 + 1, "gold_block")
    g.set_block(cx, y2 + 6, z1 + 1, "ochre_froglight")

    # 2. LOWER (1F eave beneath waist skirt, directly above central arch):
    #    Deep-Blue Ground Gold-Lettered "新 华 门" Plaque (石青地金字楷书「新华门」匾额!)
    g.fill(cx - 3, 7, z1 + 1, cx + 3, 8, z1 + 1, "blue_concrete")
    g.add_text_display(
        cx + 0.5, 7.05, z1 + 2.08, 0.0,
        "新 华 门", color="#FFD700", bold=True, scale_x=4.8, scale_y=4.8, background=-535551404,
    )

    # Hanging big red lanterns flanking Xinhuamen arches on South facade!
    for lx in (cx - 14, cx - 5, cx + 5, cx + 14):
        g.set_block(lx, 7, z1 + 1, "chain")
        g.set_block(lx, 6, z1 + 1, "red_stained_glass")
        g.set_block(lx, 5, z1 + 1, "ochre_froglight")

    # Interior wooden staircase from East ground room up to 2F Baoyuelou Gallery!
    for step in range(9):
        g.fill(x1 - 3, 1 + step, cz - 4 + step, x1 - 2, 1 + step, cz - 4 + step, "dark_oak_stairs[facing=south]")
        g.fill(x1 - 3, 2 + step, cz - 4 + step, x1 - 2, 5 + step, cz - 4 + step, "air")
    g.fill(x1 - 3, y2, cz - 4, x1 - 2, y2, cz + 4, "air")

    # Furnish 2F Baoyuelou Gallery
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

    # 3. Sculpted White-Marble Guardian Lions (石狮) flanking the Central Gate!
    for sx in (cx - 7, cx + 7):
        sz = z1 + 4
        g.fill(sx - 1, 1, sz - 1, sx + 1, 2, sz + 1, "smooth_quartz")
        g.fill(sx - 1, 2, sz - 1, sx + 1, 2, sz + 1, "chiseled_quartz_block")
        g.set_block(sx, 3, sz, "polished_diorite")
        g.set_block(sx, 4, sz, "smooth_quartz")
        g.set_block(sx, 3, sz - 1, "smooth_quartz_stairs[facing=south]")
        g.set_block(sx, 5, sz, "smooth_quartz_slab[type=bottom]")

    # 4. Iconic White-Marble Flag Platform & Five-Star Red Flag (新华门前国旗杆与五星红旗!)
    # Offset slightly west/centered on forecourt (keep straight sightline from spawn (-20, 514) through arch clear!)
    # Placed at (-20, 505): slender pole rises cleanly while leaving wide unobstructed view of "为人民服务" behind it!
    fz_flag = 505
    g.fill(cx - 2, 1, fz_flag - 2, cx + 2, 1, fz_flag + 2, "smooth_quartz")
    g.fill(cx - 1, 2, fz_flag - 1, cx + 1, 2, fz_flag + 1, "chiseled_quartz_block")
    # Sleek silver flagpole rising to Y = 21 with golden finial orb
    g.fill(cx, 3, fz_flag, cx, 20, fz_flag, "iron_bars")
    g.set_block(cx, 21, fz_flag, "gold_block")
    # Waving Five-Star Red Flag (5x3 vibrant red cloth with golden star corner at Y = 17..19, flying East!)
    for fx_off in range(1, 7):
        wave_z = fz_flag + (1 if fx_off in (3, 4) else 0)
        g.fill(cx + fx_off, 17, wave_z, cx + fx_off, 19, wave_z, "red_concrete")
    g.set_block(cx + 1, 19, fz_flag, "gold_block")
    g.set_block(cx + 2, 19, fz_flag, "yellow_concrete")
    g.set_block(cx + 2, 18, fz_flag, "yellow_concrete")

    # 5. Symmetrical Pure-Red Eight-Character Walls (八字红墙) joining Xinhuamen (Z=489) seamlessly to Z=495 Red Wall!
    for side in (-1, 1):
        for i in range(29):
            wx = (x0 - 1 - i) if side == -1 else (x1 + 1 + i)
            wz = cz + int(round(i * (6.0 / 28.0)))  # Sweeps cleanly from Z=489 -> Z=495!
            g.fill(wx, 1, wz - 1, wx, 1, wz + 1, "stone_bricks")
            # PURE DEEP IMPERIAL RED WALL (红底!) — NO noisy stripes so white slogans read cleanly!
            g.fill(wx, 2, wz - 1, wx, 5, wz + 1, "red_concrete")
            # Glazed golden-green wall coping eaves
            g.fill(wx, 6, wz - 2, wx, 6, wz + 2, "bamboo_planks")
            g.set_block(wx, 6, wz + 2, "dark_prismarine")
            g.set_block(wx, 6, wz - 2, "dark_prismarine")
            g.set_block(wx, 7, wz, "yellow_concrete")

    # Exact Real-World Slogans on Left & Right Eight-Character Red Walls (红底白字金边，按八字墙斜角精准贴合!)
    # Left (West) Wall: X = -69..-41, midpoint (-54.5, 492), outward normal yaw = -12.1°
    g.add_text_display(
        -54.5, 3.0, 493.65, -12.1,
        "伟大的中国共产党万岁！", color="#FFFFFF", bold=True, scale_x=4.6, scale_y=4.6, background=0, shadow=True,
    )
    # Right (East) Wall: X = +1..+29, midpoint (+15.5, 492), outward normal yaw = +12.1°
    g.add_text_display(
        15.5, 3.0, 493.65, 12.1,
        "战无不胜的毛泽东思想万岁！", color="#FFFFFF", bold=True, scale_x=4.6, scale_y=4.6, background=0, shadow=True,
    )

    # 6. PURE DEEP-RED Inner Screen Wall (纯正红底大红影壁 + 鎏金大字「为人民服务」 at (-20, +469)!)
    sw_z = 469
    sw_hw = 15  # 31m wide x 9m tall real-scale Xinhuamen Screen Wall!
    # White-marble carved Sumeru plinth & floral apron
    g.fill(cx - sw_hw - 2, 0, sw_z - 3, cx + sw_hw + 2, 0, sw_z + 3, "smooth_quartz")
    g.fill(cx - sw_hw - 1, 1, sw_z - 1, cx + sw_hw + 1, 2, sw_z + 1, "smooth_quartz")
    g.fill(cx - sw_hw - 1, 1, sw_z - 1, cx + sw_hw + 1, 1, sw_z + 1, "chiseled_quartz_block")
    # Lush red/gold flowers in marble apron directly in front of plinth
    for fx in range(cx - sw_hw + 1, cx + sw_hw):
        g.set_block(fx, 1, sw_z + 2, "red_tulip" if fx % 2 == 0 else "dandelion")

    # PURE DEEP CRIMSON-RED WALL FACE (红底，绝无金底/金框!!) from Y = 3..7!
    g.fill(cx - sw_hw, 3, sw_z - 1, cx + sw_hw, 7, sw_z + 1, "red_concrete")
    # Subtle red_terracotta architectural trim border only on outer columns (keeps whole face pure imperial red!)
    g.fill(cx - sw_hw, 3, sw_z + 1, cx - sw_hw, 7, sw_z + 1, "red_terracotta")
    g.fill(cx + sw_hw, 3, sw_z + 1, cx + sw_hw, 7, sw_z + 1, "red_terracotta")

    # RAZOR-SHARP GLOWING GOLDEN CALLIGRAPHY: 「为 人 民 服 务」 flush on the pure red wall (z = sw_z + 2.06 -> South face of z=sw_z+1 is sw_z+2.0!)
    # Positioned at Y = 3.85 with scale 9.5x9.5 (~2.0m tall crisp glowing gold letters centered right in Xinhuamen's arch view!)
    g.add_text_display(
        cx + 0.5, 3.85, sw_z + 2.08, 0.0,
        "为 人 民 服 务", color="#FFD700", bold=True, scale_x=9.5, scale_y=9.5, background=0, shadow=True, view_range=5.0,
    )

    # Authentic Yellow-Glazed Green-Trimmed Screen Wall Roof Eaves (黄琉璃瓦绿剪边影壁顶, Y = 8..10)
    g.fill(cx - sw_hw - 2, 8, sw_z - 2, cx + sw_hw + 2, 8, sw_z + 2, "dark_prismarine")
    g.fill(cx - sw_hw - 1, 9, sw_z - 1, cx + sw_hw + 1, 9, sw_z + 1, "bamboo_planks")
    g.fill(cx - sw_hw, 10, sw_z, cx + sw_hw, 10, sw_z, "yellow_concrete")
    g.set_block(cx - sw_hw, 11, sw_z, "gold_block")
    g.set_block(cx + sw_hw, 11, sw_z, "gold_block")

    # Warm uplight lanterns & flanking ancient imperial cypresses
    for lx in (cx - 12, cx - 6, cx, cx + 6, cx + 12):
        g.set_block(lx, 0, sw_z + 3, "ochre_froglight")
    for px in (cx - 20, cx + 20):
        _plant_pine_or_willow(g, px, 1, sw_z, kind="pine")


def build_yingtai_island_palaces(g: WorldGrid) -> None:
    """
    Build the Complete 1:1 Yingtai Island Imperial Palace Complex (瀛台岛) on Nanhai (X=88, Z=204..396):
    - 80m White-Marble 7-Arch Yingtai Bridge (瀛台桥, X=88, Z=123..204) connecting to North Bank!
    - 翔鸾阁 (2-Story 7-Bay Gatehouse facing North) + 东西双层延楼
    - 涵元殿 & 蓬莱阁 ("屋包山" terraced 2-level Main Palace)
    - 藻韵楼 (East), 绮思楼 (West), 香扆殿, 补桐书屋, 春明楼 & 迎薰亭 (South Octagonal Pavilion)
    """
    print("  [Nanhai 2/6] Building 1:1 Yingtai Island Palaces (瀛台桥/翔鸾阁/涵元殿/蓬莱阁/香扆殿/迎薰亭)...")
    cx = 88

    # 1. Iconic 80m White-Marble 7-Arch Yingtai Bridge from North Shore (Z=123..204)
    _build_marble_arch_bridge(g, 123, 204, cx, axis="z", width=9, arches=7, y_deck=2)
    g.add_text_display(cx + 0.5, 5.2, 123.5, 180.0, "瀛 台 桥", "#FFD700", True, 3.0, 3.0, background=-535551404)
    g.fill(cx - 5, 0, 205, cx + 5, 0, 215, "smooth_quartz")

    # 2. 翔鸾阁 (Xiangluan Pavilion — 2-Story 7-Bay North Gatehouse facing North at (88, 224))
    xl = build_imperial_hall(
        g, cx=cx, cz=224, y_ground=0, half_w=17, half_d=7, wall_h=6, platform_h=2,
        roof_style="xieshan", roof_color="yellow", two_story=True,
        wall_style="imperial_red", front_side="north", stair_sides=("north", "south"),
        has_dragon_ramp=True, ridge_axis="x", plaque_text="翔 鸾 阁",
    )
    y1 = xl["y_floor"] + 1
    g.fill(cx - 2, y1, xl["z0"] + 1, cx + 2, y1, xl["z1"] - 1, "red_carpet")
    for side in (-1, 1):
        g.fill(cx + side * 8, y1, 224, cx + side * 8, y1 + 3, 224, "dark_oak_planks")
        g.set_block(cx + side * 8, y1 + 3, 225, "gold_block")
        g.set_block(cx + side * 12, y1, 224, "spruce_stairs[facing=west]" if side == 1 else "spruce_stairs[facing=east]")
        g.set_block(cx + side * 11, y1, 224, "dark_oak_slab[type=top]")
    y2 = xl["y_floor2"] + 1
    g.fill(cx - 10, y2, 223, cx + 10, y2, 225, "yellow_carpet")
    for ox in (-8, 0, 8):
        g.set_block(cx + ox, y2, 224, "dark_oak_slab[type=top]")
        g.set_block(cx + ox, y2 + 1, 224, "decorated_pot")

    # Twin Embracing Cloistered Wing Galleries (东西延楼)
    build_covered_corridor(g, cx - 34, 226, cx - 19, 226, y_floor=1, roof_color="yellow")
    build_covered_corridor(g, cx + 19, 226, cx + 34, 226, y_floor=1, roof_color="yellow")
    build_covered_corridor(g, cx - 34, 226, cx - 34, 265, y_floor=1, roof_color="yellow")
    build_covered_corridor(g, cx + 34, 226, cx + 34, 265, y_floor=1, roof_color="yellow")

    # Hilltop Marble Staircase + Flanking Taihu Rockery Slopes up to Hanyuan Terrace (Y=4)
    for step in range(4):
        sz = 240 + step * 2
        g.fill(cx - 6, 0, sz, cx + 6, step + 1, sz + 1, "smooth_quartz")
        g.fill(cx - 5, step + 1, sz, cx + 5, step + 1, sz, "smooth_quartz_stairs[facing=south]")
    for side in (-1, 1):
        for ox in range(8, 20):
            for oz in range(241, 249):
                rh = max(1, min(4, (oz - 240) // 2 + ((ox + oz) % 2)))
                g.fill(cx + side * ox, 1, oz, cx + side * ox, rh, oz, "mossy_cobblestone" if (ox + oz) % 3 == 0 else "cobblestone")
    g.fill(cx - 26, 4, 248, cx + 26, 4, 286, "polished_diorite")

    # 3. 涵元殿 & 蓬莱阁 (Hanyuan Hall — Authentic "屋包山" North 1F / South 2F Main Palace!)
    # Lower South Waterfront Level = 蓬莱阁 (Y = 0..5)
    g.fill(cx - 19, 0, 278, cx + 19, 5, 294, "red_terracotta")
    g.fill(cx - 17, 1, 279, cx + 17, 4, 293, "air")
    g.fill(cx - 18, 0, 279, cx + 18, 0, 294, "polished_deepslate")
    for x in range(cx - 17, cx + 18):
        if (x - cx) % 4 == 0:
            g.fill(x, 1, 294, x, 4, 294, "crimson_hyphae")
        elif abs(x - cx) <= 2:
            g.fill(x, 1, 294, x, 3, 294, "air")
        else:
            g.fill(x, 2, 294, x, 3, 294, "yellow_stained_glass_pane")
    g.add_text_display(cx + 0.5, 4.1, 295.08, 0.0, "蓬 莱 阁", "#FFD700", True, 3.0, 3.0, background=-535551404)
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
        has_dragon_ramp=True, ridge_axis="x", plaque_text="涵 元 殿",
    )
    furnish_imperial_throne_banquet_hall(g, hy, facing="south")

    # 4. 藻韵楼 (East Wing, (128, 282)) & 绮思楼 (West Wing, (48, 282))
    zy = build_imperial_hall(
        g, cx=cx + 40, cz=282, y_ground=1, half_w=8, half_d=14, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow", two_story=True,
        wall_style="imperial_red", front_side="west", stair_sides=("west",),
        has_dragon_ramp=False, ridge_axis="z", plaque_text="藻 韵 楼",
    )
    furnish_scholar_study_and_council(g, zy, mode="study")

    qs = build_imperial_hall(
        g, cx=cx - 40, cz=282, y_ground=1, half_w=8, half_d=14, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow", two_story=True,
        wall_style="imperial_red", front_side="east", stair_sides=("east",),
        has_dragon_ramp=False, ridge_axis="z", plaque_text="绮 思 楼",
    )
    furnish_scholar_study_and_council(g, qs, mode="council")

    # 5. 香扆殿 (88, 330) + 补桐书屋 (124, 336) + 春明楼 (52, 336)
    xy = build_imperial_hall(
        g, cx=cx, cz=330, y_ground=0, half_w=15, half_d=9, wall_h=6, platform_h=2,
        roof_style="juanpeng", roof_color="yellow_green",
        wall_style="imperial_red", front_side="south", stair_sides=("north", "south"),
        has_dragon_ramp=True, ridge_axis="x", plaque_text="香 扆 殿",
    )
    furnish_imperial_throne_banquet_hall(g, xy, facing="south")

    bt = build_imperial_hall(
        g, cx=cx + 36, cz=336, y_ground=0, half_w=10, half_d=7, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="west", stair_sides=("west", "south"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="补 桐 书 屋",
    )
    furnish_scholar_study_and_council(g, bt, mode="study")

    cm = build_imperial_hall(
        g, cx=cx - 36, cz=336, y_ground=0, half_w=10, half_d=7, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="grey", two_story=True,
        wall_style="grey_courtyard", front_side="east", stair_sides=("east", "south"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="春 明 楼",
    )
    furnish_scholar_study_and_council(g, cm, mode="study")

    # 6. 迎薰亭 (Double-Eave Octagonal Lakeside Pavilion at Southern Tip (88, 376))
    tx, tz = cx, 376
    g.draw_cylinder(tx, tz, 0, 2, 10.0, "smooth_quartz")
    g.draw_cylinder(tx, tz, 2, 2, 9.0, "polished_diorite")
    g.draw_cylinder(tx, tz, 3, 3, 10.0, "diorite_wall", r_inner=9.2)
    g.fill(tx - 2, 1, tz - 11, tx + 2, 2, tz - 9, "smooth_quartz")
    g.fill(tx - 2, 3, tz - 10, tx + 2, 4, tz - 9, "air")
    for k in range(8):
        ang = math.radians(k * 45 + 22.5)
        px = int(round(tx + math.cos(ang) * 7.5))
        pz = int(round(tz + math.sin(ang) * 7.5))
        g.fill(px, 3, pz, px, 8, pz, "crimson_hyphae")
        g.set_block(int(round(tx + math.cos(ang) * 6.0)), 7, int(round(tz + math.sin(ang) * 6.0)), "lantern[hanging=true]")
    g.set_block(tx, 3, tz, "quartz_pillar")
    g.fill(tx - 1, 4, tz - 1, tx + 1, 4, tz + 1, "smooth_quartz_slab[type=bottom]")
    g.set_block(tx, 5, tz, "potted_blue_orchid")
    for dx, dz in [(2, 0), (-2, 0), (0, 2), (0, -2)]:
        g.set_block(tx + dx, 3, tz + dz, "smooth_quartz_slab[type=bottom]")
    build_octagonal_pavilion_roof(g, tx, tz, y_eave=9, radius=10.5, color="yellow", double_eave=True)
    g.add_text_display(tx + 0.5, 7.6, tz + 8.6, 0.0, "迎 薰 亭", "#FFD700", True, 2.8, 2.8, background=-535551404)


def build_qinzheng_hall(g: WorldGrid) -> None:
    """Build 1:1 Qinzheng Hall & Dechang Gate (勤政殿与德昌门) at (-52, +92) on the Central Embankment."""
    print("  [Nanhai 3/6] Building 1:1 Qinzheng Hall & Dechang Gate (勤政殿/德昌门)...")
    g.fill(-84, 0, 74, -20, 0, 122, "polished_diorite")
    qz = build_imperial_hall(
        g, cx=-52, cz=90, y_ground=0, half_w=17, half_d=10, wall_h=7, platform_h=2,
        roof_style="xieshan", roof_color="yellow", double_eave=True,
        wall_style="imperial_red", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=True, ridge_axis="x", plaque_text="勤 政 殿",
    )
    furnish_imperial_throne_banquet_hall(g, qz, facing="south")
    build_imperial_hall(
        g, cx=-52, cz=117, y_ground=0, half_w=10, half_d=4, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="yellow_green",
        wall_style="imperial_red", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="德 昌 门",
    )


def build_huairentang(g: WorldGrid) -> None:
    """
    Build 1:1 Huairentang (怀仁堂 — 1952 Chinese-Style 2-Story Grand Assembly Hall)
    at its REAL-WORLD location: (-215, +24) on the middle-west shore of Zhonghai,
    NE of Fengzeyuan and West of Qinzheng Hall, facing South!
    """
    print("  [Nanhai 4/6] Building 1:1 Huairentang at REAL location (-215, +24, 中海西岸/丰泽园东北)...")
    cx, cz = -215, 24

    # Grand Ceremonial Forecourt Plaza South of Huairentang (Z = 48..84, X = -253..-177)
    g.fill(cx - 38, 0, cz + 24, cx + 38, 0, cz + 60, "smooth_quartz")
    g.fill(cx - 36, 0, cz + 26, cx + 36, 0, cz + 58, "polished_diorite")
    g.fill(cx - 10, 0, cz + 24, cx + 10, 0, cz + 60, "smooth_quartz")
    for side in (-1, 1):
        g.fill(cx + side * 22 - 8, 0, cz + 36, cx + side * 22 + 8, 0, cz + 50, "grass_block")
        for fx in range(cx + side * 22 - 6, cx + side * 22 + 7, 2):
            g.set_block(fx, 1, cz + 43, "red_tulip" if fx % 4 == 0 else "dandelion")
        _plant_pine_or_willow(g, cx + side * 30, 1, cz + 43, kind="pine")

    hr = build_imperial_hall(
        g, cx=cx, cz=cz, y_ground=0, half_w=24, half_d=19, wall_h=7, platform_h=3,
        roof_style="xieshan", roof_color="yellow_green", two_story=True,
        wall_style="imperial_red", front_side="south", stair_sides=("south", "east", "west"),
        has_dragon_ramp=True, ridge_axis="x", plaque_text="怀 仁 堂",
    )
    furnish_grand_auditorium(g, hr)


def build_fengzeyuan_and_chunouzhai(g: WorldGrid) -> None:
    """
    Build 1:1 REAL-WORLD ACCURATE Fengzeyuan Complex (丰泽园, Nanhai NW Bank, X=-255..-128, Z=+158..+232):
    - 颐年堂 (-220, +192): Center-West main council hall (坐北朝南)
    - 菊香书屋 / 紫云轩四合院 (-162, +192): Directly EAST of Yiniantang (exact real-world layout!)
    - 春耦斋 (-302, +154): NW of Fengzeyuan & directly NORTH of Jinggu, surrounded by its square lotus moat!
    """
    print("  [Nanhai 5/6] Building REAL-LAYOUT Fengzeyuan (西侧颐年堂 + 东侧菊香书屋) & Chun'ouzhai (-302, +154)...")

    # --- 1. 丰泽园大院 (X = -256..-128, Z = 158..232) ---
    g.fill(-256, 0, 158, -128, 0, 232, "smooth_stone")
    g.fill_hollow_box(-256, 1, 158, -128, 4, 232, "polished_andesite")
    g.fill_hollow_box(-256, 5, 158, -128, 5, 232, "deepslate_tiles")
    # South main Fengzeyuan gate + East & North garden gates
    g.fill(-194, 1, 232, -186, 4, 232, "air")
    g.fill(-128, 1, 192, -128, 4, 198, "air")
    g.fill(-222, 1, 158, -216, 4, 158, "air")
    g.add_text_display(-189.5, 4.4, 233.08, 0.0, "丰 泽 园", "#FFD700", True, 3.2, 3.2, background=-535556844)

    # Central grey courtyard divider wall separating Yiniantang (West) & Juxiang Study (East) with Moon Gate!
    g.fill(-192, 1, 160, -192, 4, 230, "polished_andesite")
    g.fill(-192, 5, 160, -192, 5, 230, "deepslate_tiles")
    g.fill(-192, 1, 192, -192, 3, 198, "air")

    # (A) 颐年堂 (Yiniantang — West Half of Fengzeyuan at (-224, 184), 坐北朝南!)
    yn = build_imperial_hall(
        g, cx=-224, cz=184, y_ground=0, half_w=16, half_d=9, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="颐 年 堂",
    )
    furnish_scholar_study_and_council(g, yn, mode="council")
    # Pine & peony courtyard south of Yiniantang
    for fx in (-238, -210):
        g.fill(fx - 3, 0, 210, fx + 3, 0, 218, "grass_block")
        _plant_pine_or_willow(g, fx, 1, 214, kind="pine")
        g.set_block(fx + 2, 1, 214, "dandelion")

    # (B) 菊香书屋 / 紫云轩四合院 (Directly EAST of Yiniantang at (-160, 178..218)!)
    # Main North Hall (紫云轩正房 — Library, Study & Residence at (-160, 176))
    jx = build_imperial_hall(
        g, cx=-160, cz=176, y_ground=0, half_w=16, half_d=7, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="菊 香 书 屋",
    )
    furnish_scholar_study_and_council(g, jx, mode="study")
    # East & West Side Wing Halls (东西厢房) + Cloistered Verandas framing the Chrysanthemum Courtyard!
    for side_x, face in [(-180, "east"), (-140, "west")]:
        wing = build_imperial_hall(
            g, cx=side_x, cz=204, y_ground=0, half_w=5, half_d=11, wall_h=4, platform_h=1,
            roof_style="yingshan", roof_color="grey",
            wall_style="grey_courtyard", front_side=face, stair_sides=(face,),
            has_dragon_ramp=False, ridge_axis="z",
        )
        furnish_scholar_study_and_council(g, wing, mode="study")
    build_covered_corridor(g, -180, 178, -180, 192, y_floor=1, roof_color="grey")
    build_covered_corridor(g, -140, 178, -140, 192, y_floor=1, roof_color="grey")
    # Golden Chrysanthemums & Ancient Cypress inside Juxiang Courtyard (-160, 204)
    g.fill(-166, 0, 198, -154, 0, 210, "grass_block")
    for fx in range(-165, -154, 2):
        for fz in range(199, 210, 2):
            g.set_block(fx, 1, fz, "dandelion")
    _plant_pine_or_willow(g, -160, 1, 204, kind="pine")

    # --- 2. 春耦斋 (NW of Fengzeyuan & directly North of Jinggu at (-302, +154)!) ---
    co_x, co_z = -302, 154
    _build_marble_arch_bridge(g, -286, -272, co_z, axis="x", width=5, arches=1, y_deck=1)
    _build_marble_arch_bridge(g, -332, -318, co_z, axis="x", width=5, arches=1, y_deck=1)
    _build_marble_arch_bridge(g, 124, 138, co_x, axis="z", width=5, arches=1, y_deck=1)
    _build_marble_arch_bridge(g, 170, 184, co_x, axis="z", width=5, arches=1, y_deck=1)

    co = build_imperial_hall(
        g, cx=co_x, cz=co_z, y_ground=0, half_w=11, half_d=11, wall_h=6, platform_h=1,
        roof_style="cuanjian", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "east", "west", "north"),
        has_dragon_ramp=False, plaque_text="春 耦 斋",
    )
    furnish_scholar_study_and_council(g, co, mode="dance")


def build_jinggu_and_south_gardens(g: WorldGrid) -> None:
    """
    Build:
    1. 静谷假山园林 (Jinggu Tranquil Rockery Valley) at its REAL-WORLD location:
       directly SOUTH of Chun'ouzhai & WEST of Fengzeyuan (-308, +242)!
    2. 中南海游泳池馆 (Historic Zhongnanhai Indoor Swimming Pool Hall at -195, +318, south of Fengzeyuan!)
    3. 居仁堂旧址纪念庭院 & 西南古柏园林 (-302, +370)!
    """
    print("  [Nanhai 6/6] Building REAL-LAYOUT Jinggu (-308, +242), Swimming Pool Hall (-195, +318) & SW Gardens...")

    # --- 1. 静谷假山园林 (-308, +242, directly South of Chun'ouzhai & West of Fengzeyuan!) ---
    jc_x, jc_z = -312, 242
    g.draw_cylinder(jc_x, jc_z, -3, -1, 16.0, "water")
    g.draw_cylinder(jc_x, jc_z, 0, 0, 16.0, "air")
    g.draw_cylinder(jc_x, jc_z, -4, -4, 16.0, "sand")
    for bx in range(jc_x - 14, jc_x + 15):
        t = (bx - (jc_x - 14)) / 28.0
        arch = int(round(2.5 * math.sin(t * math.pi)))
        g.fill(bx, arch, jc_z - 2, bx, arch, jc_z + 2, "smooth_stone")
        g.set_block(bx, arch + 1, jc_z - 2, "stone_brick_wall")
        g.set_block(bx, arch + 1, jc_z + 2, "stone_brick_wall")

    rock_peaks = [
        (-342, 218, 14, 11),
        (-322, 210, 13, 12),
        (-296, 214, 12, 9),
        (-348, 248, 13, 10),
        (-284, 266, 11, 8),
    ]
    rock_blks = ["cobblestone", "mossy_cobblestone", "andesite", "stone", "tuff"]
    for p_idx, (rx, rz, rad, ph) in enumerate(rock_peaks):
        for oz in range(-rad, rad + 1):
            for ox in range(-rad, rad + 1):
                d = math.hypot(ox, oz)
                if d > rad:
                    continue
                n = 1.0 - (d / rad) ** 1.3
                crag = 0.25 * math.sin(ox * 0.7 + p_idx) * math.cos(oz * 0.6)
                h = int(round(ph * max(0.0, n + crag)))
                for y in range(1, h + 1):
                    if p_idx == 0 and abs(ox) <= 2 and 1 <= y <= 4:
                        continue
                    g.set_block(rx + ox, y, rz + oz, rock_blks[(rx + ox + y * 3 + rz + oz) % len(rock_blks)])

    # Cascading Mountain Waterfall into Jinggu Pool
    for step in range(11):
        g.fill(-323, 10 - step, 220 + step, -321, 11 - step, 221 + step, "water")

    jg = build_imperial_hall(
        g, cx=-286, cz=238, y_ground=0, half_w=9, half_d=7, wall_h=5, platform_h=1,
        roof_style="juanpeng", roof_color="grey",
        wall_style="grey_courtyard", front_side="west", stair_sides=("west", "south"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="静 谷 轩",
    )
    furnish_scholar_study_and_council(g, jg, mode="study")
    g.set_block(-304, 1, 232, "smooth_quartz")
    g.set_block(-304, 2, 232, "black_carpet")
    for bx, bz in [
        (-356, 268), (-350, 272), (-344, 274), (-336, 276), (-328, 274),
        (-354, 200), (-344, 198), (-308, 198), (-272, 212), (-268, 268),
    ]:
        for oy in range(1, 8):
            g.set_block(bx, oy, bz, "bamboo[leaves=large]" if oy >= 6 else "bamboo[leaves=small]")

    # --- 2. 中南海游泳池馆 (Historic Indoor Swimming Pool Hall at (-195, +318), South of Fengzeyuan!) ---
    sp = build_imperial_hall(
        g, cx=-195, cz=318, y_ground=0, half_w=20, half_d=14, wall_h=7, platform_h=1,
        roof_style="xieshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="east", stair_sides=("east", "north"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="中南海游泳池",
    )
    # Furnish Indoor Standard 25m Heated Swimming Pool + Lane Lines + Poolside Lounge & Study Corner!
    y_p = sp["y_floor"]
    px0, px1 = sp["cx"] - 13, sp["cx"] + 11
    pz0, pz1 = sp["cz"] - 7, sp["cz"] + 7
    g.fill(sp["x0"] + 1, y_p, sp["z0"] + 1, sp["x1"] - 1, y_p, sp["z1"] - 1, "smooth_quartz")
    g.fill(px0 - 1, y_p - 3, pz0 - 1, px1 + 1, y_p, pz1 + 1, "smooth_quartz")
    g.fill(px0, y_p - 2, pz0, px1, y_p, pz1, "water")
    # Blue-and-white ceramic pool tiles & lane markings on pool floor
    g.fill(px0, y_p - 3, pz0, px1, y_p - 3, pz1, "cyan_concrete")
    for lz_lane in (sp["cz"] - 3, sp["cz"], sp["cz"] + 3):
        g.fill(px0 + 1, y_p - 3, lz_lane, px1 - 1, y_p - 3, lz_lane, "white_concrete")
    # Underwater glowing pool lights!
    for lx_p in range(px0 + 3, px1 - 2, 6):
        g.set_block(lx_p, y_p - 2, pz0 - 1, "ochre_froglight")
        g.set_block(lx_p, y_p - 2, pz1 + 1, "ochre_froglight")
    # Poolside lounge chairs, study bookshelves & tea corner along west gallery!
    g.fill(sp["x0"] + 1, y_p + 1, sp["cz"] - 5, sp["x0"] + 1, y_p + 4, sp["cz"] + 5, "bookshelf")
    for lz_c in (sp["cz"] - 4, sp["cz"], sp["cz"] + 4):
        g.set_block(sp["x0"] + 3, y_p + 1, lz_c, "spruce_stairs[facing=west]")
        g.set_block(sp["x0"] + 4, y_p + 1, lz_c, "dark_oak_slab[type=top]")

    # --- 3. 居仁堂旧址纪念庭院 (SW Zhongnanhai Historic Courtyard at (-302, +375)) ---
    g.fill(-344, 0, 336, -260, 0, 416, "smooth_stone")
    g.fill_hollow_box(-344, 1, 336, -260, 4, 416, "polished_andesite")
    g.fill_hollow_box(-344, 5, 336, -260, 5, 416, "deepslate_tiles")
    g.fill(-260, 1, 372, -260, 4, 378, "air")
    jr = build_imperial_hall(
        g, cx=-302, cz=366, y_ground=0, half_w=18, half_d=10, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="grey", two_story=True,
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "east"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="居 仁 堂",
    )
    furnish_scholar_study_and_council(g, jr, mode="council")
    for fx in (-322, -282):
        g.fill(fx - 4, 0, 392, fx + 4, 0, 404, "grass_block")
        _plant_pine_or_willow(g, fx, 1, 398, kind="pine")
        g.set_block(fx + 2, 1, 398, "red_tulip")
