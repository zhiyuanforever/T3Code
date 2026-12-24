"""
1:1 Scale Real-World Accurate Northern & Zhonghai Architectural Masterpieces
(with Authentic East/West Lakefront Orientations, Walkable Furnished Interiors & Golden Plaques!):

1. 紫光阁大院 (Ziguangge Compound, -162, -235 — AUTHENTICALLY FACING EAST OVER ZHONGHAI LAKE!):
   - 紫光阁主楼: 2-story 7-bay (N-S 41m x E-W 21m) 黄剪边绿琉璃瓦庑殿顶 facing EAST
   - Front 5-bay 卷棚歇山抱厦 projecting EAST toward Zhonghai + Marble Terrace & Archway
   - 武成殿 directly WEST behind Ziguangge (-216, -235) + N/S corridors & side halls!
2. 西花厅两进四合院 (Xihuating, -278, -415) surrounded by blooming crabapple orchards!
3. 万善殿 & 千圣殿半岛 (Wanshan at +238, -348 & Qiansheng at +276, -348 — AUTHENTICALLY FACING WEST!):
   - 万善殿 faces WEST across Zhonghai directly opposite Ziguangge (Three Golden Buddhas inside!)
   - 千圣殿 Round Conical Golden Hall sits directly EAST behind Wanshan (7-Tier Thousand-Buddha Pagoda inside!)
4. 水云榭 ("太液秋风", +148, -262) — Further out in Zhonghai center, 7-Arch Marble Bridge,
   Imperial Stele with crisp golden "太 液 秋 风" text!
5. 淑清院 & 流水音 & 清音阁古戏台 (+284, -125)
6. 国务院北区传统四合院 (-275, -108), 东岸御苑长廊 & 海晏亭/游船船坞!
"""

from __future__ import annotations

import math

from palace_arch import (
    build_chinese_roof,
    build_covered_corridor,
    build_imperial_hall,
    build_marble_platform,
    build_octagonal_pavilion_roof,
    furnish_buddhist_hall,
    furnish_diplomatic_reception_hall,
    furnish_imperial_throne_banquet_hall,
    furnish_scholar_study_and_council,
)
from terrain_lakes import _build_marble_arch_bridge, _plant_pine_or_willow
from world_grid import WorldGrid


def build_ziguangge_compound(g: WorldGrid) -> None:
    """
    Build 100% Real-World Accurate 1:1 Ziguangge Compound (紫光阁坐西朝东面朝中海 + 后武成殿)
    on the Northwest Shore of Zhonghai!
    """
    print("  [Zhonghai 1/6] Building REAL-ORIENTATION Ziguangge (紫光阁坐西朝东/五间东抱厦/后武成殿)...")
    cx, cz = -162, -235

    # Red Imperial Courtyard Wall enclosing Ziguangge (East) & Wucheng Hall (West) (X=-248..-122, Z=-278..-192)
    g.fill(-248, 0, -278, -122, 0, -192, "polished_diorite")
    g.fill_hollow_box(-248, 1, -278, -122, 4, -192, "red_terracotta")
    g.fill_hollow_box(-248, 5, -278, -122, 5, -192, "bamboo_planks")
    # Grand open East Waterfront Gate facing Zhonghai Lake + South Garden Gate!
    g.fill(-122, 1, cz - 8, -122, 5, cz + 8, "air")
    g.fill(cx - 5, 1, -192, cx + 5, 5, -192, "air")

    # Carved Imperial Archway (紫光阁临海牌坊) directly on the East Waterfront Approach (-122, cz)!
    for pz in (cz - 6, cz - 2, cz + 2, cz + 6):
        g.set_block(-122, 1, pz, "smooth_quartz")
        g.fill(-122, 2, pz, -122, 7, pz, "crimson_hyphae")
    g.fill(-122, 7, cz - 6, -122, 7, cz + 6, "warped_planks")
    g.fill(-123, 8, cz - 7, -121, 8, cz + 7, "bamboo_planks")
    g.fill(-122, 9, cz - 3, -122, 9, cz + 3, "gold_block")

    # 1. 紫光阁主楼 (2-Story 7-Bay N-S 41m x E-W 21m, AUTHENTICALLY FACING EAST over Zhonghai Lake!)
    zg = build_imperial_hall(
        g, cx=cx, cz=cz, y_ground=0, half_w=10, half_d=20, wall_h=6, platform_h=2,
        roof_style="wudian", roof_color="green_yellow", two_story=True,
        wall_style="imperial_red", front_side="east", stair_sides=("east", "west", "south"),
        has_dragon_ramp=True, ridge_axis="z", plaque_text="紫 光 阁",
    )
    furnish_diplomatic_reception_hall(g, zg, facing="east")

    # Authentic 5-Bay Front Rolled-Ridge Veranda Porch (前五间卷棚歇山抱厦 projecting EAST toward Zhonghai!)
    bx0, bx1 = cx + 11, cx + 17
    bz0, bz1 = cz - 12, cz + 12
    y_f = zg["y_floor"]
    g.fill(bx0, 0, bz0 - 2, bx1 + 2, y_f, bz1 + 2, "smooth_quartz")
    g.fill(bx0, y_f + 1, bz0, bx1, y_f + 6, bz1, "air")
    for z in range(bz0, bz1 + 1, 6):
        g.set_block(bx1, y_f + 1, z, "smooth_quartz")
        g.fill(bx1, y_f + 2, z, bx1, y_f + 5, z, "crimson_hyphae")
    g.fill(bx0, y_f + 6, bz0, bx1, y_f + 6, bz1, "warped_planks")
    build_chinese_roof(
        g, bx0, bz0, bx1, bz1, y_eave=y_f + 7,
        style="juanpeng", color="green_yellow", overhang=2, ridge_axis="z",
    )
    g.fill(bx0, y_f + 1, cz - 2, bx1 + 1, y_f + 1, cz + 2, "red_carpet")
    for step in range(3):
        g.fill(bx1 + 2 + step, 2 - step, cz - 4, bx1 + 2 + step, 2 - step, cz + 4, "smooth_quartz_stairs[facing=west]")

    # 2. 武成殿 (Wucheng Hall — Directly WEST behind Ziguangge at (-214, -235), facing East!)
    wc = build_imperial_hall(
        g, cx=-214, cz=cz, y_ground=0, half_w=9, half_d=18, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow",
        wall_style="imperial_red", front_side="east", stair_sides=("east",),
        has_dragon_ramp=False, ridge_axis="z", plaque_text="武 成 殿",
    )
    furnish_imperial_throne_banquet_hall(g, wc, facing="south")

    # Cloistered North & South Wing Galleries linking Ziguangge & Wucheng Hall!
    build_covered_corridor(g, -214, cz - 26, cx + 10, cz - 26, y_floor=1, roof_color="green_yellow")
    build_covered_corridor(g, -214, cz + 26, cx + 10, cz + 26, y_floor=1, roof_color="green_yellow")

    # Courtyard Ancient Cypresses & Peony Flowerbeds
    for gx, gz in [(-188, cz - 14), (-188, cz + 14), (-136, cz - 24), (-136, cz + 24)]:
        g.fill(gx - 3, 0, gz - 3, gx + 3, 0, gz + 3, "grass_block")
        _plant_pine_or_willow(g, gx, 1, gz, kind="pine")
        g.set_block(gx + 2, 1, gz, "red_tulip")


def build_xihuating_compound(g: WorldGrid) -> None:
    """Build 1:1 Xihuating (西花厅两进四合院) in NW Zhongnanhai at (-278, -415) with crabapple orchards."""
    print("  [Zhonghai 2/6] Building 1:1 Xihuating (西花厅两进四合院 + 海棠花海 + 室内办公起居)...")
    cx, cz = -278, -415

    g.fill(-324, 0, -465, -232, 0, -365, "smooth_stone")
    g.fill_hollow_box(-324, 1, -465, -232, 4, -365, "polished_andesite")
    g.fill_hollow_box(-324, 5, -465, -232, 5, -365, "deepslate_tiles")
    g.fill(cx - 3, 1, -365, cx + 3, 4, -365, "air")
    build_imperial_hall(
        g, cx=cx, cz=-366, y_ground=0, half_w=8, half_d=3, wall_h=4, platform_h=0,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="西 花 厅",
    )
    g.fill(-232, 1, cz - 3, -232, 4, cz + 3, "air")

    # Middle Festooned Gate (垂花门)
    g.fill(cx - 30, 0, -402, cx + 30, 3, -402, "polished_andesite")
    g.fill(cx - 30, 4, -402, cx + 30, 4, -402, "deepslate_tiles")
    g.fill(cx - 4, 1, -402, cx + 4, 4, -402, "air")
    g.fill(cx - 5, 1, -403, cx - 5, 4, -401, "red_terracotta")
    g.fill(cx + 5, 1, -403, cx + 5, 4, -401, "red_terracotta")
    build_chinese_roof(g, cx - 5, -404, cx + 5, -400, y_eave=5, style="juanpeng", color="grey", overhang=1)
    g.set_block(cx - 3, 4, -401, "lantern[hanging=true]")
    g.set_block(cx + 3, 4, -401, "lantern[hanging=true]")

    main_h = build_imperial_hall(
        g, cx=cx, cz=-445, y_ground=0, half_w=18, half_d=8, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="西花厅正房",
    )
    furnish_scholar_study_and_council(g, main_h, mode="study")

    front_h = build_imperial_hall(
        g, cx=cx, cz=-384, y_ground=0, half_w=15, half_d=6, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="north", stair_sides=("north", "south"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, front_h, mode="council")

    for side_x, face in [(cx - 28, "east"), (cx + 28, "west")]:
        wing = build_imperial_hall(
            g, cx=side_x, cz=-424, y_ground=0, half_w=6, half_d=14, wall_h=4, platform_h=1,
            roof_style="yingshan", roof_color="grey",
            wall_style="grey_courtyard", front_side=face, stair_sides=(face,),
            has_dragon_ramp=False, ridge_axis="z",
        )
        furnish_scholar_study_and_council(g, wing, mode="study")

    build_covered_corridor(g, cx - 24, -442, cx - 24, -404, y_floor=1, roof_color="grey")
    build_covered_corridor(g, cx + 24, -442, cx + 24, -404, y_floor=1, roof_color="grey")
    build_covered_corridor(g, cx - 24, -404, cx - 6, -404, y_floor=1, roof_color="grey")
    build_covered_corridor(g, cx + 6, -404, cx + 24, -404, y_floor=1, roof_color="grey")

    for tx, tz in [(cx - 12, -424), (cx + 12, -424), (cx - 12, -412), (cx + 12, -412), (cx - 18, -374), (cx + 18, -374)]:
        g.fill(tx - 2, 0, tz - 2, tx + 2, 0, tz + 2, "grass_block")
        _plant_pine_or_willow(g, tx, 1, tz, kind="crabapple")
        g.set_block(tx + 2, 1, tz, "pink_tulip")


def build_wanshan_and_qiansheng_peninsula(g: WorldGrid) -> None:
    """
    Build 100% Real-World Accurate Wanshan Hall & Qiansheng Round Hall (万善殿坐东朝西正对紫光阁 + 后千圣殿)
    on the NE Zhonghai Peninsula (X=214..304, Z=-390..-306)!
    """
    print("  [Zhonghai 3/6] Building REAL-ORIENTATION Wanshan Hall (万善殿坐东朝西/三世佛) & Qiansheng (千圣殿/七层塔)...")
    cz = -348

    g.fill(214, 0, -390, 304, 0, -306, "polished_diorite")

    # 1. 万善殿 (Wanshan Hall — AUTHENTICALLY FACING WEST across Zhonghai directly opposite Ziguangge!)
    ws = build_imperial_hall(
        g, cx=236, cz=cz, y_ground=0, half_w=10, half_d=16, wall_h=7, platform_h=2,
        roof_style="xieshan", roof_color="yellow", double_eave=True,
        wall_style="imperial_red", front_side="west", stair_sides=("west", "east"),
        has_dragon_ramp=True, ridge_axis="z", plaque_text="万 善 殿",
    )
    furnish_buddhist_hall(g, ws, facing="west")

    # 2. 千圣殿 (Qiansheng Circular Conical Golden Hall — Directly EAST behind Wanshan Hall at (282, -348)!)
    qx, qz = 282, cz
    rad = 13.0
    g.draw_cylinder(qx, qz, 0, 2, rad + 3.0, "smooth_quartz")
    g.draw_cylinder(qx, qz, 2, 2, rad + 2.0, "polished_deepslate")
    g.draw_cylinder(qx, qz, 3, 3, rad + 3.0, "diorite_wall", r_inner=rad + 2.1)
    # West entrance stairs connecting from Wanshan Hall courtyard
    for step in range(3):
        g.fill(qx - 16 - step, 2 - step, qz - 3, qx - 16 - step, 2 - step, qz + 3, "smooth_quartz_stairs[facing=east]")
    g.fill(qx - 16, 3, qz - 3, qx - 14, 5, qz + 3, "air")

    g.draw_cylinder(qx, qz, 3, 11, rad, "red_terracotta", r_inner=rad - 1.4)
    g.draw_cylinder(qx, qz, 3, 11, rad - 1.5, "air")
    g.draw_cylinder(qx, qz, 10, 10, rad + 0.2, "cyan_terracotta", r_inner=rad - 1.4)
    g.draw_cylinder(qx, qz, 11, 11, rad + 0.4, "warped_planks", r_inner=rad - 1.4)
    for k in range(12):
        ang = math.radians(k * 30)
        px = int(round(qx + math.cos(ang) * (rad - 0.3)))
        pz = int(round(qz + math.sin(ang) * (rad - 0.3)))
        g.fill(px, 3, pz, px, 10, pz, "crimson_hyphae")
        g.set_block(int(round(qx + math.cos(ang) * (rad - 3.2))), 9, int(round(qz + math.sin(ang) * (rad - 3.2))), "lantern[hanging=true]")
    # Open grand West doorway straight into Qiansheng Rotunda!
    g.fill(qx - 14, 3, qz - 2, qx - 11, 7, qz + 2, "air")
    g.fill(qx - 13, 3, qz - 2, qx - 4, 3, qz + 2, "red_carpet")
    g.add_text_display(qx - 13.6, 8.2, qz + 0.5, 90.0, "千 圣 殿", "#FFD700", True, 3.0, 3.0, background=-535551404)

    build_octagonal_pavilion_roof(g, qx, qz, y_eave=12, radius=rad + 2.5, color="yellow", double_eave=False)

    # Interior 7-Tier Carved Golden-Wood Thousand-Buddha Pagoda (七层千佛木塔)!
    g.draw_cylinder(qx, qz, 3, 4, 4.5, "smooth_quartz")
    g.draw_cylinder(qx, qz, 4, 4, 4.7, "gold_block", r_inner=3.8)
    for tier in range(7):
        ty = 5 + tier * 2
        tr = max(1.2, 3.8 - tier * 0.42)
        g.draw_cylinder(qx, qz, ty, ty, tr, "dark_oak_planks")
        g.draw_cylinder(qx, qz, ty + 1, ty + 1, tr + 0.5, "gold_block", r_inner=max(0.0, tr - 0.6))
        if tier % 2 == 0:
            g.set_block(qx + int(round(tr)), ty, qz, "ochre_froglight")
            g.set_block(qx - int(round(tr)), ty, qz, "ochre_froglight")
            g.set_block(qx, ty, qz + int(round(tr)), "ochre_froglight")
            g.set_block(qx, ty, qz - int(round(tr)), "ochre_froglight")
    g.fill(qx, 19, qz, qx, 21, qz, "gold_block")
    g.set_block(qx, 22, qz, "ochre_froglight")

    # Cloistered Crimson Corridors & Bronze Incense Cauldron linking Wanshan (236) & Qiansheng (282)!
    build_covered_corridor(g, 248, cz - 18, 272, cz - 18, y_floor=1, roof_color="yellow")
    build_covered_corridor(g, 248, cz + 18, 272, cz + 18, y_floor=1, roof_color="yellow")
    g.fill(257, 1, cz - 1, 259, 1, cz + 1, "smooth_quartz")
    g.set_block(258, 2, cz, "cauldron")
    for pz in (cz - 10, cz + 10):
        g.fill(256, 0, pz - 2, 260, 0, pz + 2, "grass_block")
        _plant_pine_or_willow(g, 258, 1, pz, kind="pine")


def build_shuiyunxie_islet(g: WorldGrid) -> None:
    """
    Build 1:1 Shuiyunxie ("太液秋风" — Lake-Center Islet Water Pavilion at (+148, -262))
    connected by an elegant 7-Arch White-Marble Bridge (X=165..244) to the East Shore!
    """
    print("  [Zhonghai 4/6] Building 1:1 Shuiyunxie (水云榭湖心小岛 · 「太液秋风」御碑亭)...")
    cx, cz = 148, -262

    _build_marble_arch_bridge(g, 164, 244, cz, axis="x", width=7, arches=7, y_deck=2)

    g.draw_cylinder(cx, cz, 0, 1, 16.5, "smooth_quartz")
    g.draw_cylinder(cx, cz, 1, 1, 15.5, "polished_diorite")
    g.draw_cylinder(cx, cz, 2, 2, 16.5, "diorite_wall", r_inner=15.7)
    g.fill(cx + 14, 2, cz - 3, cx + 17, 5, cz + 3, "air")

    y_f = build_marble_platform(
        g, cx - 8, cz - 8, cx + 8, cz + 8, y_base=1, height=1,
        stair_sides=("east", "west", "south", "north"), has_dragon_ramp=False, balustrade=True,
    )
    for ox in (-6, -2, 2, 6):
        for oz in (-6, -2, 2, 6):
            if abs(ox) == 6 and abs(oz) == 6:
                continue
            if abs(ox) == 6 or abs(oz) == 6:
                g.set_block(cx + ox, y_f + 1, cz + oz, "smooth_quartz")
                g.fill(cx + ox, y_f + 2, cz + oz, cx + ox, y_f + 6, cz + oz, "crimson_hyphae")
                if abs(ox) == 2 and abs(oz) == 6:
                    g.fill(cx - 1, y_f + 1, cz + oz, cx + 1, y_f + 1, cz + oz, "air")
    g.fill_hollow_box(cx - 6, y_f + 6, cz - 6, cx + 6, y_f + 6, cz + 6, "warped_planks")
    for lx, lz in [(cx - 5, cz), (cx + 5, cz), (cx, cz - 5), (cx, cz + 5)]:
        g.set_block(lx, y_f + 5, lz, "lantern[hanging=true]")

    build_chinese_roof(g, cx - 7, cz - 7, cx + 7, cz + 7, y_eave=y_f + 7, style="xieshan", color="yellow", overhang=2)
    build_chinese_roof(g, cx - 4, cz - 9, cx + 4, cz + 9, y_eave=y_f + 7, style="juanpeng", color="yellow", overhang=1, ridge_axis="z")

    # Centerpiece: Carved "太液秋风" Imperial Stele (乾隆御碑) with crisp golden calligraphy!
    g.fill(cx - 2, y_f + 1, cz - 1, cx + 2, y_f + 1, cz + 1, "chiseled_quartz_block")
    g.fill(cx - 1, y_f + 2, cz, cx + 1, y_f + 5, cz, "polished_blackstone")
    g.fill(cx - 1, y_f + 6, cz, cx + 1, y_f + 6, cz, "smooth_quartz")
    g.set_block(cx, y_f + 7, cz, "gold_block")
    g.add_text_display(cx + 0.5, y_f + 3.2, cz + 1.06, 0.0, "太液秋风", "#FFD700", True, 2.6, 2.6, background=0)
    g.add_text_display(cx + 0.5, y_f + 3.2, cz - 0.06, 180.0, "太液秋风", "#FFD700", True, 2.6, 2.6, background=0)
    g.add_text_display(cx - 7.2, y_f + 6.4, cz + 0.5, 90.0, "水 云 榭", "#FFD700", True, 2.8, 2.8, background=-535551404)


def build_shuqing_and_liushuiyin(g: WorldGrid) -> None:
    """Build 1:1 Shuqing Courtyard, Liushuiyin Flowing-Cup Pavilion (曲水流觞) & Qingyin Opera Theater Hall!"""
    print("  [Zhonghai 5/6] Building 1:1 Shuqing & Liushuiyin (淑清院/流水音曲水流觞/清音阁古戏台)...")
    lx, lz = 276, -148
    for oz in range(-12, 13):
        for ox in range(-7, 8):
            d = math.hypot(ox, oz * 0.7)
            if d <= 8:
                rh = int(round(9 * (1.0 - d / 8.5)))
                for y in range(1, rh + 1):
                    g.set_block(296 + ox, y, lz + oz, "mossy_cobblestone" if (ox + y) % 3 == 0 else "cobblestone")
    for step in range(9):
        g.fill(294 - step, 8 - step, lz - 1, 294 - step, 9 - step, lz + 1, "water")

    g.fill(lx - 8, 0, lz - 8, lx + 8, 1, lz + 8, "smooth_quartz")
    canal_pts = [
        (lx + 8, lz), (lx + 6, lz), (lx + 5, lz - 3), (lx + 3, lz - 4), (lx, lz - 4),
        (lx - 3, lz - 3), (lx - 4, lz), (lx - 3, lz + 3), (lx, lz + 4), (lx + 3, lz + 3),
        (lx + 4, lz + 1), (lx + 1, lz), (lx - 1, lz), (lx - 5, lz + 1), (lx - 8, lz + 1),
    ]
    for i in range(len(canal_pts) - 1):
        p0, p1 = canal_pts[i], canal_pts[i + 1]
        g.draw_line_2d(p0[0], p0[1], p1[0], p1[1], 1, 1.8, "water")
        g.draw_line_2d(p0[0], p0[1], p1[0], p1[1], 0, 1.8, "stone_bricks")

    for k in range(8):
        ang = math.radians(k * 45 + 22.5)
        px = int(round(lx + math.cos(ang) * 7.2))
        pz = int(round(lz + math.sin(ang) * 7.2))
        g.fill(px, 2, pz, px, 7, pz, "crimson_hyphae")
        g.set_block(int(round(lx + math.cos(ang) * 5.8)), 6, int(round(lz + math.sin(ang) * 5.8)), "lantern[hanging=true]")
    build_octagonal_pavilion_roof(g, lx, lz, y_eave=8, radius=9.5, color="green_yellow", double_eave=False)
    g.add_text_display(lx - 7.6, 6.8, lz + 0.5, 90.0, "流 水 音", "#FFD700", True, 2.8, 2.8, background=-535551404)

    qy = build_imperial_hall(
        g, cx=292, cz=-94, y_ground=0, half_w=13, half_d=11, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow", two_story=True,
        wall_style="imperial_red", front_side="west", stair_sides=("west", "north"),
        has_dragon_ramp=False, ridge_axis="z", plaque_text="清 音 阁",
    )
    y1 = qy["y_floor"] + 1
    cx_q, cz_q = qy["cx"], qy["cz"]
    g.fill(cx_q + 2, y1, cz_q - 5, cx_q + 10, y1 + 1, cz_q + 5, "spruce_planks")
    g.fill(cx_q + 3, y1 + 2, cz_q - 4, cx_q + 9, y1 + 2, cz_q + 4, "red_carpet")
    for sx in (cx_q + 3, cx_q + 9):
        for sz in (cz_q - 4, cz_q + 4):
            g.fill(sx, y1 + 2, sz, sx, y1 + 5, sz, "crimson_hyphae")
    g.fill(cx_q + 10, y1 + 2, cz_q - 4, cx_q + 10, y1 + 5, cz_q + 4, "gold_block")
    g.set_block(cx_q + 6, y1 + 2, cz_q, "dark_oak_slab[type=top]")
    g.set_block(cx_q + 6, y1 + 2, cz_q - 2, "crimson_stairs[facing=south]")
    g.set_block(cx_q + 6, y1 + 2, cz_q + 2, "crimson_stairs[facing=north]")
    for oz in (-4, 0, 4):
        g.set_block(cx_q - 5, y1, cz_q + oz, "dark_oak_slab[type=top]")
        g.set_block(cx_q - 5, y1 + 1, cz_q + oz, "flower_pot")
        g.set_block(cx_q - 7, y1, cz_q + oz, "spruce_stairs[facing=east]")
    y2 = qy["y_floor2"] + 1
    g.fill(cx_q - 1, qy["y_floor2"], cz_q - 6, cx_q + 10, qy["y_floor2"], cz_q + 6, "air")
    g.fill(cx_q - 2, y2, cz_q - 6, cx_q - 2, y2, cz_q + 6, "dark_oak_fence")
    for oz in (-4, 0, 4):
        g.set_block(cx_q - 5, y2, cz_q + oz, "spruce_stairs[facing=east]")

    build_covered_corridor(g, 286, -138, 286, -110, y_floor=1, roof_color="green_yellow")
    for bz in range(-175, -155, 3):
        for bx in range(260, 275, 4):
            for oy in range(1, 7):
                g.set_block(bx, oy, bz, "bamboo[leaves=large]" if oy >= 5 else "bamboo[leaves=small]")


def build_supporting_courtyards_and_lakeside_pavilions(g: WorldGrid) -> None:
    """
    Build West Zhonghai Historic Courtyard (国务院北区小礼堂/西楼大厅风貌 at -275, -108),
    Nanhai West Shore Haiyan Pavilion & Boathouse, and East Shore Imperial Garden Corridors!
    """
    print("  [Zhonghai 6/6] Building West State Courtyard, East Garden Corridors & Lakeside Pavilions...")

    # --- 1. 国务院北区古建庭院 (North of West Gate, South of Ziguangge at (-275, -108)) ---
    g.fill(-335, 0, -152, -212, 0, -56, "smooth_stone")
    g.fill_hollow_box(-335, 1, -152, -212, 4, -56, "polished_andesite")
    g.fill_hollow_box(-335, 5, -152, -212, 5, -56, "deepslate_tiles")
    g.fill(-212, 1, -112, -212, 4, -104, "air")
    h1 = build_imperial_hall(
        g, cx=-274, cz=-128, y_ground=0, half_w=20, half_d=9, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x", plaque_text="国务院礼堂",
    )
    furnish_scholar_study_and_council(g, h1, mode="council")
    h1_s = build_imperial_hall(
        g, cx=-274, cz=-80, y_ground=0, half_w=17, half_d=8, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="north", stair_sides=("north", "south"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, h1_s, mode="study")
    build_covered_corridor(g, -308, -124, -308, -82, y_floor=1, roof_color="grey")
    build_covered_corridor(g, -240, -124, -240, -82, y_floor=1, roof_color="grey")
    for gx, gz in [(-292, -104), (-256, -104)]:
        g.fill(gx - 4, 0, gz - 4, gx + 4, 0, gz + 4, "grass_block")
        _plant_pine_or_willow(g, gx, 1, gz, kind="pine")
        g.set_block(gx + 2, 1, gz, "red_tulip")

    # --- 2. Nanhai West Shore Viewing Pavilion (海晏亭 at (-126, 330)) & Imperial Boathouse (游船船坞) ---
    px, pz = -126, 330
    g.draw_cylinder(px, pz, 0, 1, 9.0, "smooth_quartz")
    for k in range(8):
        ang = math.radians(k * 45 + 22.5)
        g.fill(int(round(px + math.cos(ang) * 6.5)), 2, int(round(pz + math.sin(ang) * 6.5)),
               int(round(px + math.cos(ang) * 6.5)), 7, int(round(pz + math.sin(ang) * 6.5)), "crimson_hyphae")
    g.set_block(px, 2, pz, "smooth_quartz")
    g.set_block(px, 3, pz, "potted_red_tulip")
    build_octagonal_pavilion_roof(g, px, pz, y_eave=8, radius=9.0, color="yellow_green", double_eave=False)
    g.add_text_display(px + 7.6, 6.8, pz + 0.5, -90.0, "海 晏 亭", "#FFD700", True, 2.6, 2.6, background=-535551404)

    g.fill(-126, 0, 396, -104, 0, 414, "spruce_planks")
    g.fill(-118, -3, 399, -104, -1, 411, "water")
    g.fill(-118, 0, 399, -104, 0, 411, "air")
    for bx in (-124, -115, -106):
        g.fill(bx, 1, 397, bx, 5, 397, "red_terracotta")
        g.fill(bx, 1, 413, bx, 5, 413, "red_terracotta")
    build_chinese_roof(g, -125, 397, -105, 413, y_eave=6, style="juanpeng", color="grey", overhang=1, ridge_axis="x")

    # --- 3. East Shore Imperial Garden Halls & Long Scenic Covered Corridor (东岸长廊) ---
    build_covered_corridor(g, 326, 165, 326, 395, y_floor=1, roof_color="grey")
    for gz in (225, 345):
        eg = build_imperial_hall(
            g, cx=316, cz=gz, y_ground=0, half_w=9, half_d=12, wall_h=5, platform_h=1,
            roof_style="xieshan", roof_color="grey",
            wall_style="grey_courtyard", front_side="west", stair_sides=("west",),
            has_dragon_ramp=False, ridge_axis="z",
        )
        furnish_scholar_study_and_council(g, eg, mode="study")

    nx, nz = 288, -468
    g.draw_cylinder(nx, nz, 0, 1, 9.0, "smooth_quartz")
    for k in range(8):
        ang = math.radians(k * 45 + 22.5)
        g.fill(int(round(nx + math.cos(ang) * 6.5)), 2, int(round(nz + math.sin(ang) * 6.5)),
               int(round(nx + math.cos(ang) * 6.5)), 7, int(round(nz + math.sin(ang) * 6.5)), "crimson_hyphae")
    build_octagonal_pavilion_roof(g, nx, nz, y_eave=8, radius=9.0, color="yellow", double_eave=False)
