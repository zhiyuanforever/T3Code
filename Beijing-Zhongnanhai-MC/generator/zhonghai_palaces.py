"""
1:1 Scale Northern & Zhonghai Architectural Masterpieces (with Complete Walkable Furnished Interiors!):
1. 紫光阁大院 (Ziguangge Compound — Hall of Purple Splendor + 武成殿 + 临水汉白玉平台 + 牌坊)
   - Authentic 2-story 7-bay 黄剪边绿琉璃瓦庑殿顶 + front 5-bay 卷棚歇山抱厦
   - 1F Diplomatic State Reception Hall with 青绿山水画巨幅屏风; 2F Historic Imperial Merit-Portrait Gallery!
2. 西花厅两进四合院 (Xihuating Courtyard Compound — NW Zhonghai surrounded by blooming crabapples!)
3. 万善殿 & 千圣殿半岛 (Wanshan Hall with Three Golden Buddhas + Qiansheng Round Hall with 7-Tier Thousand-Buddha Pagoda!)
4. 水云榭 — "太液秋风" (Shuiyunxie Islet Water Pavilion + 5-Arch Marble Bridge + Imperial Stele!)
5. 淑清院 & 流水音 (Jiangnan Garden with real indoor flowing-cup canal 曲水流觞 + 云绘楼/清音阁 Opera Stage!)
6. 西区政务古建四合院群 & 东岸/南岸滨水游廊与赏荷亭 (Complete 1:1 Imperial Park Architecture!)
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
    furnish_buddhist_hall,
    furnish_diplomatic_reception_hall,
    furnish_imperial_throne_banquet_hall,
    furnish_scholar_study_and_council,
)
from terrain_lakes import _build_marble_arch_bridge, _plant_pine_or_willow
from world_grid import WorldGrid


def build_ziguangge_compound(g: WorldGrid) -> None:
    """
    Build 1:1 Ziguangge Compound (紫光阁 + 前抱厦 + 武成殿 + 东西配殿 + 临海汉白玉月台)
    on the western shore of Zhonghai at (-175, -235)!
    """
    print("  [Zhonghai 1/6] Building 1:1 Ziguangge (紫光阁/武成殿 — 绿琉璃黄剪边庑殿顶 + 外交会客厅)...")
    cx, cz = -175, -235

    # Red imperial compound courtyard wall enclosing Ziguangge & rear Wucheng Hall (X = -255..-126, Z = -282..-188)
    g.fill(-252, 0, -280, -128, 0, -190, "polished_diorite")
    g.fill_hollow_box(-252, 1, -280, -128, 4, -190, "red_terracotta")
    g.fill_hollow_box(-252, 5, -280, -128, 5, -190, "bamboo_planks")
    # Grand open East waterfront entrance facing Zhonghai Lake & South ceremonial gate!
    g.fill(-128, 1, cz - 7, -128, 5, cz + 7, "air")
    g.fill(cx - 5, 1, -190, cx + 5, 5, -190, "air")

    # Carved Imperial Archway (紫光阁临海牌坊) framing the waterfront approach at (-126, cz)
    for pz in (cz - 6, cz - 2, cz + 2, cz + 6):
        g.set_block(-126, 1, pz, "smooth_quartz")
        g.fill(-126, 2, pz, -126, 7, pz, "crimson_hyphae")
    g.fill(-126, 7, cz - 6, -126, 7, cz + 6, "warped_planks")
    g.fill(-127, 8, cz - 7, -125, 8, cz + 7, "bamboo_planks")
    g.fill(-126, 9, cz - 3, -126, 9, cz + 3, "gold_block")

    # 1. 紫光阁主楼 (Ziguangge — 2-Story 7-Bay Imperial Palace, 41m x 21m, oriented facing South-East/East!)
    # Authentic 单檐/重檐黄剪边绿琉璃瓦庑殿顶 (green_yellow wudian roof)!
    zg = build_imperial_hall(
        g, cx=cx, cz=cz, y_ground=0, half_w=20, half_d=10, wall_h=6, platform_h=2,
        roof_style="wudian", roof_color="green_yellow", two_story=True,
        wall_style="imperial_red", front_side="south", stair_sides=("south", "east", "north"),
        has_dragon_ramp=True, ridge_axis="x",
    )
    furnish_diplomatic_reception_hall(g, zg)

    # Authentic 5-Bay Front Rolled-Ridge Veranda Porch (前五间卷棚歇山抱厦 projecting South at (cx, cz+14))!
    bx0, bx1 = cx - 12, cx + 12
    bz0, bz1 = cz + 11, cz + 17
    y_f = zg["y_floor"]
    g.fill(bx0 - 2, 0, bz0, bx1 + 2, y_f, bz1 + 2, "smooth_quartz")
    g.fill(bx0, y_f + 1, bz0, bx1, y_f + 6, bz1, "air")
    for x in range(bx0, bx1 + 1, 6):
        g.set_block(x, y_f + 1, bz1, "smooth_quartz")
        g.fill(x, y_f + 2, bz1, x, y_f + 5, bz1, "crimson_hyphae")
    g.fill(bx0, y_f + 6, bz0, bx1, y_f + 6, bz1, "warped_planks")
    build_chinese_roof(
        g, bx0, bz0, bx1, bz1, y_eave=y_f + 7,
        style="juanpeng", color="green_yellow", overhang=2, ridge_axis="x",
    )
    # Red carpet through front porch straight into Ziguangge Diplomatic Hall!
    g.fill(cx - 2, y_f + 1, bz0, cx + 2, y_f + 1, bz1 + 1, "red_carpet")
    # Front porch steps down to courtyard
    for step in range(3):
        g.fill(cx - 4, 2 - step, bz1 + 2 + step, cx + 4, 2 - step, bz1 + 2 + step, "smooth_quartz_stairs[facing=north]")

    # 2. 武成殿 (Wucheng Hall — Rear Matching 7-Bay Palace at (-175, -264) directly north of Ziguangge!)
    wc = build_imperial_hall(
        g, cx=cx, cz=cz - 32, y_ground=0, half_w=17, half_d=8, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow",
        wall_style="imperial_red", front_side="south", stair_sides=("south",),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_imperial_throne_banquet_hall(g, wc, facing="south")

    # Cloistered Side Wing Galleries linking Ziguangge & Wucheng Hall
    build_covered_corridor(g, cx - 26, cz - 30, cx - 26, cz + 14, y_floor=1, roof_color="green_yellow")
    build_covered_corridor(g, cx + 26, cz - 30, cx + 26, cz + 14, y_floor=1, roof_color="green_yellow")

    # West Imperial Reception Annex (紫光阁西配殿) + Landscaped Pine & Peony Courtyard Gardens inside West Wing!
    zg_w = build_imperial_hall(
        g, cx=-228, cz=cz - 6, y_ground=0, half_w=10, half_d=18, wall_h=5, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow",
        wall_style="imperial_red", front_side="east", stair_sides=("east",),
        has_dragon_ramp=False, ridge_axis="z",
    )
    furnish_scholar_study_and_council(g, zg_w, mode="council")
    for gx, gz in [(-228, cz + 26), (-205, cz + 26), (-145, cz + 26), (-145, cz - 26)]:
        g.fill(gx - 4, 0, gz - 4, gx + 4, 0, gz + 4, "grass_block")
        _plant_pine_or_willow(g, gx, 1, gz, kind="pine")
        g.set_block(gx + 2, 1, gz + 2, "red_tulip")
        g.set_block(gx - 2, 1, gz - 2, "dandelion")


def build_xihuating_compound(g: WorldGrid) -> None:
    """
    Build 1:1 Xihuating (西花厅 — Historic Dignified Beijing Two-Courtyard Siheyuan)
    in NW Zhongnanhai at (-278, -415), surrounded by blooming Spring Crabapple Trees (海棠花海)!
    """
    print("  [Zhonghai 2/6] Building 1:1 Xihuating (西花厅两进四合院 + 海棠花海 + 完整室内办公起居)...")
    cx, cz = -278, -415

    # Grey-brick traditional Beijing compound outer wall (X = -324..-232, Z = -465..-365)
    g.fill(-324, 0, -465, -232, 0, -365, "smooth_stone")
    g.fill_hollow_box(-324, 1, -465, -232, 4, -365, "polished_andesite")
    g.fill_hollow_box(-324, 5, -465, -232, 5, -365, "deepslate_tiles")
    # Main South Entrance Gate & Inner Screen Wall (照壁)
    g.fill(cx - 3, 1, -365, cx + 3, 4, -365, "air")
    build_imperial_hall(
        g, cx=cx, cz=-366, y_ground=0, half_w=8, half_d=3, wall_h=4, platform_h=0,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    # East garden driveway gate
    g.fill(-232, 1, cz - 3, -232, 4, cz + 3, "air")

    # 1. Front Courtyard & Middle Decorative Festooned Gate (垂花门 at (cx, -402))
    g.fill(cx - 30, 0, -402, cx + 30, 3, -402, "polished_andesite")
    g.fill(cx - 30, 4, -402, cx + 30, 4, -402, "deepslate_tiles")
    g.fill(cx - 4, 1, -402, cx + 4, 4, -402, "air")
    # Hanging red lanterns & carved canopy on Chuihuamen (垂花门!)
    g.fill(cx - 5, 1, -403, cx - 5, 4, -401, "red_terracotta")
    g.fill(cx + 5, 1, -403, cx + 5, 4, -401, "red_terracotta")
    build_chinese_roof(g, cx - 5, -404, cx + 5, -400, y_eave=5, style="juanpeng", color="grey", overhang=1)
    g.set_block(cx - 3, 4, -401, "lantern[hanging=true]")
    g.set_block(cx + 3, 4, -401, "lantern[hanging=true]")

    # 2. Inner Courtyard Main Hall (西花厅正房 — Furnished Reception Hall, Study/Office & Bedroom at (cx, -445)!)
    main_h = build_imperial_hall(
        g, cx=cx, cz=-445, y_ground=0, half_w=18, half_d=8, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, main_h, mode="study")

    # Front Hall (前厅会客厅 — Conference & Guest Reception Hall at (cx, -384))
    front_h = build_imperial_hall(
        g, cx=cx, cz=-384, y_ground=0, half_w=15, half_d=6, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="north", stair_sides=("north", "south"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, front_h, mode="council")

    # East & West Side Wing Halls (东西厢房 — Staff Study, Dining Room & Archive!)
    for side_x, face in [(cx - 28, "east"), (cx + 28, "west")]:
        wing = build_imperial_hall(
            g, cx=side_x, cz=-424, y_ground=0, half_w=6, half_d=14, wall_h=4, platform_h=1,
            roof_style="yingshan", roof_color="grey",
            wall_style="grey_courtyard", front_side=face, stair_sides=(face,),
            has_dragon_ramp=False, ridge_axis="z",
        )
        furnish_scholar_study_and_council(g, wing, mode="study")

    # Cloistered Verandas (抄手游廊) connecting Main Hall, Wing Halls & Chuihuamen!
    build_covered_corridor(g, cx - 24, -442, cx - 24, -404, y_floor=1, roof_color="grey")
    build_covered_corridor(g, cx + 24, -442, cx + 24, -404, y_floor=1, roof_color="grey")
    build_covered_corridor(g, cx - 24, -404, cx - 6, -404, y_floor=1, roof_color="grey")
    build_covered_corridor(g, cx + 6, -404, cx + 24, -404, y_floor=1, roof_color="grey")

    # Iconic Xihuating Blooming Crabapple Blossom Courtyard (西花厅海棠树!)
    for tx, tz in [(cx - 12, -424), (cx + 12, -424), (cx - 12, -412), (cx + 12, -412), (cx - 18, -374), (cx + 18, -374)]:
        g.fill(tx - 2, 0, tz - 2, tx + 2, 0, tz + 2, "grass_block")
        _plant_pine_or_willow(g, tx, 1, tz, kind="crabapple")
        g.set_block(tx + 2, 1, tz, "pink_tulip")


def build_wanshan_and_qiansheng_peninsula(g: WorldGrid) -> None:
    """
    Build 1:1 Wanshan Hall & Qiansheng Round Hall (万善殿与千圣殿) on the scenic
    3-sided NE Zhonghai Peninsula (+250, -348):
    - 万善殿 (+250, -326): Double-eave golden glazed Xieshan Buddhist palace with Three Golden Buddhas (三世佛)!
    - 千圣殿 (+250, -374): Iconic Circular Conical Golden-Domed Hall housing the 7-Tier Thousand-Buddha Wooden Pagoda!
    """
    print("  [Zhonghai 3/6] Building 1:1 Wanshan Hall (万善殿/三世佛) & Qiansheng Round Hall (千圣殿/七层千佛塔)...")
    cx = 250

    # Stone-paved peninsula plaza & white-marble waterfront railings around Wanshan Peninsula
    g.fill(222, 0, -402, 278, 0, -298, "polished_diorite")

    # 1. 万善殿 (Wanshan Hall — Grand Double-Eave Golden-Roofed Imperial Buddhist Palace at (250, -326))
    ws = build_imperial_hall(
        g, cx=cx, cz=-326, y_ground=0, half_w=16, half_d=10, wall_h=7, platform_h=2,
        roof_style="xieshan", roof_color="yellow", double_eave=True,
        wall_style="imperial_red", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=True, ridge_axis="x",
    )
    furnish_buddhist_hall(g, ws)

    # 2. 千圣殿 (Qiansheng Round Domed Hall at (250, -374), radius 13m!)
    qx, qz = cx, -374
    rad = 13.0
    # Circular White Marble Platform + Balustrade + South/North Stairways
    g.draw_cylinder(qx, qz, 0, 2, rad + 3.0, "smooth_quartz")
    g.draw_cylinder(qx, qz, 2, 2, rad + 2.0, "polished_deepslate")
    g.draw_cylinder(qx, qz, 3, 3, rad + 3.0, "diorite_wall", r_inner=rad + 2.1)
    # South entrance stairs from Wanshan Hall
    for step in range(3):
        g.fill(qx - 3, 2 - step, qz + 16 + step, qx + 3, 2 - step, qz + 16 + step, "smooth_quartz_stairs[facing=north]")
    g.fill(qx - 3, 3, qz + 15, qx + 3, 5, qz + 16, "air")

    # Circular Red-Lacquer & Lattice Rotunda Wall (Y = 3..11)
    g.draw_cylinder(qx, qz, 3, 11, rad, "red_terracotta", r_inner=rad - 1.4)
    g.draw_cylinder(qx, qz, 3, 11, rad - 1.5, "air")
    g.draw_cylinder(qx, qz, 10, 10, rad + 0.2, "cyan_terracotta", r_inner=rad - 1.4)
    g.draw_cylinder(qx, qz, 11, 11, rad + 0.4, "warped_planks", r_inner=rad - 1.4)
    # 12 Circular Crimson Columns & Lattice Windows around rotunda
    for k in range(12):
        ang = math.radians(k * 30)
        px = int(round(qx + math.cos(ang) * (rad - 0.3)))
        pz = int(round(qz + math.sin(ang) * (rad - 0.3)))
        g.fill(px, 3, pz, px, 10, pz, "crimson_hyphae")
        # Hanging lantern inside each bay
        lx = int(round(qx + math.cos(ang) * (rad - 3.2)))
        lz = int(round(qz + math.sin(ang) * (rad - 3.2)))
        g.set_block(lx, 9, lz, "lantern[hanging=true]")
    # Open grand South doorway straight into Qiansheng Rotunda!
    g.fill(qx - 2, 3, qz + 11, qx + 2, 7, qz + 14, "air")
    g.fill(qx - 2, 3, qz + 4, qx + 2, 3, qz + 13, "red_carpet")

    # Iconic Conical Golden-Glazed Round Dome Roof (圆顶攒尖顶, Y = 12..26!)
    build_octagonal_pavilion_roof(g, qx, qz, y_eave=12, radius=rad + 2.5, color="yellow", double_eave=False)

    # Interior Crown Jewel: The Legendary 7-Tier Carved Golden-Wood Thousand-Buddha Pagoda (七层千佛木塔)!
    g.draw_cylinder(qx, qz, 3, 4, 4.5, "smooth_quartz")  # Carved octagonal marble base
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
    # Golden lotus spire rising to the rotunda ceiling!
    g.fill(qx, 19, qz, qx, 21, qz, "gold_block")
    g.set_block(qx, 22, qz, "ochre_froglight")

    # Cloistered Crimson Corridor & Bronze Incense Cauldron Courtyard linking Wanshan & Qiansheng!
    build_covered_corridor(g, cx - 18, -366, cx - 18, -334, y_floor=1, roof_color="yellow")
    build_covered_corridor(g, cx + 18, -366, cx + 18, -334, y_floor=1, roof_color="yellow")
    g.fill(cx - 1, 1, -350, cx + 1, 1, -348, "smooth_quartz")
    g.set_block(cx, 2, -349, "cauldron")
    for px in (cx - 10, cx + 10):
        g.fill(px - 2, 0, -352, px + 2, 0, -347, "grass_block")
        _plant_pine_or_willow(g, px, 1, -349, kind="pine")


def build_shuiyunxie_islet(g: WorldGrid) -> None:
    """
    Build 1:1 Shuiyunxie ("太液秋风" — One of the Eight Great Views of Beijing!)
    on its own marble islet in East Zhonghai at (+168, -260):
    - Graceful 5-Arch White-Marble Bridge connecting east shore (+185..+242) to the islet
    - Open Cross-Plan Four-Porch Imperial Water Pavilion (单檐歇山顶四出抱厦)
    - Inside: Carved Imperial "太液秋风" Stele (乾隆御碑) on marble dragon-turtle plinth + red benches!
    """
    print("  [Zhonghai 4/6] Building 1:1 Shuiyunxie Water Pavilion (水云榭 · 太液秋风御碑亭)...")
    cx, cz = 168, -260

    # 5-Arch White-Marble Bridge from East Shore to Shuiyunxie Islet
    _build_marble_arch_bridge(g, 184, 244, cz, axis="x", width=7, arches=5, y_deck=2)

    # White-marble circular terrace rimming Shuiyunxie Islet
    g.draw_cylinder(cx, cz, 0, 1, 16.5, "smooth_quartz")
    g.draw_cylinder(cx, cz, 1, 1, 15.5, "polished_diorite")
    g.draw_cylinder(cx, cz, 2, 2, 16.5, "diorite_wall", r_inner=15.7)
    # Clear bridge arrival opening on East side
    g.fill(cx + 14, 2, cz - 3, cx + 17, 5, cz + 3, "air")

    # Raised Central Square Platform (15m x 15m) + Open 4-Porch Pavilion Columns!
    y_f = build_marble_platform(
        g, cx - 8, cz - 8, cx + 8, cz + 8, y_base=1, height=1,
        stair_sides=("east", "west", "south", "north"), has_dragon_ramp=False, balustrade=True,
    )
    # 12 Crimson Columns arranged in authentic cross-plan (四出抱厦!)
    for ox in (-6, -2, 2, 6):
        for oz in (-6, -2, 2, 6):
            if abs(ox) == 6 and abs(oz) == 6:
                continue
            if abs(ox) == 6 or abs(oz) == 6:
                g.set_block(cx + ox, y_f + 1, cz + oz, "smooth_quartz")
                g.fill(cx + ox, y_f + 2, cz + oz, cx + ox, y_f + 6, cz + oz, "crimson_hyphae")
                # Red carved resting benches along perimeter bays
                if abs(ox) == 2 and abs(oz) == 6:
                    g.fill(cx - 1, y_f + 1, cz + oz, cx + 1, y_f + 1, cz + oz, "air")  # Walkway opening
    # Painted eave ring & hanging red lanterns
    g.fill_hollow_box(cx - 6, y_f + 6, cz - 6, cx + 6, y_f + 6, cz + 6, "warped_planks")
    for lx, lz in [(cx - 5, cz), (cx + 5, cz), (cx, cz - 5), (cx, cz + 5)]:
        g.set_block(lx, y_f + 5, lz, "lantern[hanging=true]")

    # Sweeping Golden-Glazed Xieshan Roof + Cross-Porch Gable Roofs!
    build_chinese_roof(g, cx - 7, cz - 7, cx + 7, cz + 7, y_eave=y_f + 7, style="xieshan", color="yellow", overhang=2)
    build_chinese_roof(g, cx - 4, cz - 9, cx + 4, cz + 9, y_eave=y_f + 7, style="juanpeng", color="yellow", overhang=1, ridge_axis="z")

    # Centerpiece Inside Shuiyunxie: Carved "太液秋风" Imperial Stele (御碑) on Dragon-Turtle Plinth!
    g.fill(cx - 2, y_f + 1, cz - 1, cx + 2, y_f + 1, cz + 1, "chiseled_quartz_block")
    g.fill(cx - 1, y_f + 2, cz, cx + 1, y_f + 5, cz, "polished_blackstone")
    g.set_block(cx, y_f + 3, cz, "gold_block")
    g.set_block(cx, y_f + 4, cz, "gold_block")
    g.fill(cx - 1, y_f + 6, cz, cx + 1, y_f + 6, cz, "smooth_quartz")
    g.set_block(cx, y_f + 7, cz, "gold_block")


def build_shuqing_and_liushuiyin(g: WorldGrid) -> None:
    """
    Build 1:1 Shuqing Courtyard & Liushuiyin (淑清院与流水音 — Authentic Jiangnan Garden-within-a-Garden!)
    on the East Bank of Zhonghai (+285, -125):
    - 流水音亭 (+278, -145): Open pavilion with a REAL winding spring-water canal (曲水流觞)
      carved directly through its white-marble floor, fed by a sculpted Taihu rockery cascade!
    - 云绘楼 & 清音阁 (+296, -98): 2-Story Classical Imperial Garden Opera Theater Hall with an
      interior wooden Peking Opera Stage (古戏台), carved balcony boxes & tea lounge!
    - Winding covered corridors, lotus pond, bamboo grove & zigzag stone footbridge!
    """
    print("  [Zhonghai 5/6] Building 1:1 Shuqing & Liushuiyin (淑清院/流水音曲水流觞/清音阁古戏台)...")

    # 1. Sculpted Rockery Spring Waterfall & 流水音亭 ("曲水流觞" Flowing-Cup Pavilion at (276, -148))
    lx, lz = 276, -148
    # Rockery mountain behind pavilion (east side X = 290..304)
    for oz in range(-12, 13):
        for ox in range(-7, 8):
            d = math.hypot(ox, oz * 0.7)
            if d <= 8:
                rh = int(round(9 * (1.0 - d / 8.5)))
                for y in range(1, rh + 1):
                    g.set_block(296 + ox, y, lz + oz, "mossy_cobblestone" if (ox + y) % 3 == 0 else "cobblestone")
    # Cascading spring waterfall descending west into pavilion floor channel!
    for step in range(9):
        g.fill(294 - step, 8 - step, lz - 1, 294 - step, 9 - step, lz + 1, "water")

    # Open White-Marble Platform for 流水音亭 (15m x 15m)
    g.fill(lx - 8, 0, lz - 8, lx + 8, 1, lz + 8, "smooth_quartz")
    # Carve authentic winding S-shaped Flowing-Cup Spring Canal (曲水流觞石渠!) RIGHT THROUGH THE FLOOR!
    canal_pts = [
        (lx + 8, lz), (lx + 6, lz), (lx + 5, lz - 3), (lx + 3, lz - 4), (lx, lz - 4),
        (lx - 3, lz - 3), (lx - 4, lz), (lx - 3, lz + 3), (lx, lz + 4), (lx + 3, lz + 3),
        (lx + 4, lz + 1), (lx + 1, lz), (lx - 1, lz), (lx - 5, lz + 1), (lx - 8, lz + 1),
    ]
    for i in range(len(canal_pts) - 1):
        p0, p1 = canal_pts[i], canal_pts[i + 1]
        g.draw_line_2d(p0[0], p0[1], p1[0], p1[1], 1, 1.8, "water")
        g.draw_line_2d(p0[0], p0[1], p1[0], p1[1], 0, 1.8, "stone_bricks")

    # Pavilion crimson columns, warm lanterns & green-yellow octagonal roof!
    for k in range(8):
        ang = math.radians(k * 45 + 22.5)
        px = int(round(lx + math.cos(ang) * 7.2))
        pz = int(round(lz + math.sin(ang) * 7.2))
        g.fill(px, 2, pz, px, 7, pz, "crimson_hyphae")
        g.set_block(int(round(lx + math.cos(ang) * 5.8)), 6, int(round(lz + math.sin(ang) * 5.8)), "lantern[hanging=true]")
    build_octagonal_pavilion_roof(g, lx, lz, y_eave=8, radius=9.5, color="green_yellow", double_eave=False)

    # 2. 云绘楼 & 清音阁 (2-Story Classical Imperial Opera Theater Hall at (292, -94)!)
    qy = build_imperial_hall(
        g, cx=292, cz=-94, y_ground=0, half_w=13, half_d=11, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="green_yellow", two_story=True,
        wall_style="imperial_red", front_side="west", stair_sides=("west", "north"),
        has_dragon_ramp=False, ridge_axis="z",
    )
    # Furnish Interior Classical Peking Opera Stage (古戏台!) inside 清音阁!
    y1 = qy["y_floor"] + 1
    cx_q, cz_q = qy["cx"], qy["cz"]
    # Raised Carved Wooden Opera Stage on East half with 4 scarlet stage pillars & gold backdrop!
    g.fill(cx_q + 2, y1, cz_q - 5, cx_q + 10, y1 + 1, cz_q + 5, "spruce_planks")
    g.fill(cx_q + 3, y1 + 2, cz_q - 4, cx_q + 9, y1 + 2, cz_q + 4, "red_carpet")
    for sx in (cx_q + 3, cx_q + 9):
        for sz in (cz_q - 4, cz_q + 4):
            g.fill(sx, y1 + 2, sz, sx, y1 + 5, sz, "crimson_hyphae")
    g.fill(cx_q + 10, y1 + 2, cz_q - 4, cx_q + 10, y1 + 5, cz_q + 4, "gold_block")
    g.set_block(cx_q + 6, y1 + 2, cz_q, "dark_oak_slab[type=top]")  # Classic "一桌二椅" Opera props!
    g.set_block(cx_q + 6, y1 + 2, cz_q - 2, "crimson_stairs[facing=south]")
    g.set_block(cx_q + 6, y1 + 2, cz_q + 2, "crimson_stairs[facing=north]")
    # Audience Tea Tables & Viewing Chairs on West half facing the Opera Stage!
    for oz in (-4, 0, 4):
        g.set_block(cx_q - 5, y1, cz_q + oz, "dark_oak_slab[type=top]")
        g.set_block(cx_q - 5, y1 + 1, cz_q + oz, "flower_pot")
        g.set_block(cx_q - 7, y1, cz_q + oz, "spruce_stairs[facing=east]")
    # Carve open 2F balcony looking down onto the Opera Stage!
    y2 = qy["y_floor2"] + 1
    g.fill(cx_q - 1, qy["y_floor2"], cz_q - 6, cx_q + 10, qy["y_floor2"], cz_q + 6, "air")
    g.fill(cx_q - 2, y2, cz_q - 6, cx_q - 2, y2, cz_q + 6, "dark_oak_fence")
    for oz in (-4, 0, 4):
        g.set_block(cx_q - 5, y2, cz_q + oz, "spruce_stairs[facing=east]")

    # Connecting Zigzag Corridor & Bamboo Grove
    build_covered_corridor(g, 286, -138, 286, -110, y_floor=1, roof_color="green_yellow")
    for bz in range(-175, -155, 3):
        for bx in range(260, 275, 4):
            for oy in range(1, 7):
                g.set_block(bx, oy, bz, "bamboo[leaves=large]" if oy >= 5 else "bamboo[leaves=small]")


def build_supporting_courtyards_and_lakeside_pavilions(g: WorldGrid) -> None:
    """
    Complete the 1:1 Zhongnanhai imperial park landscape with:
    - West Zhonghai Traditional Beijing Courtyard Halls (国务院北区传统四合院/办公院落群 at (-275, -75) & (-275, +35))
    - East Bank Lakeside Covered Corridors & Garden Pavilions (东岸御花园游廊与赏荷亭)
    - Nanhai West Shore Viewing Pavilion (海晏亭 / 兰室 at (-126, 335)) & Imperial Boathouse (游船船坞)!
    """
    print("  [Zhonghai 6/6] Building West Courtyard Complexes, East Garden Corridors & Lakeside Pavilions...")

    # --- 1. West Zhonghai Classic Beijing Multi-Courtyard Compound 1 (North of West Gate, (-275, -88)) ---
    g.fill(-330, 0, -135, -210, 0, -45, "smooth_stone")
    g.fill_hollow_box(-330, 1, -135, -210, 4, -45, "polished_andesite")
    g.fill_hollow_box(-330, 5, -135, -210, 5, -45, "deepslate_tiles")
    g.fill(-210, 1, -94, -210, 4, -86, "air")
    h1 = build_imperial_hall(
        g, cx=-270, cz=-112, y_ground=0, half_w=20, half_d=9, wall_h=6, platform_h=1,
        roof_style="xieshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "north"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, h1, mode="council")
    h1_s = build_imperial_hall(
        g, cx=-270, cz=-68, y_ground=0, half_w=17, half_d=8, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="north", stair_sides=("north", "south"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, h1_s, mode="study")
    build_covered_corridor(g, -304, -110, -304, -70, y_floor=1, roof_color="grey")
    build_covered_corridor(g, -236, -110, -236, -70, y_floor=1, roof_color="grey")
    for gx, gz in [(-288, -90), (-252, -90)]:
        g.fill(gx - 4, 0, gz - 4, gx + 4, 0, gz + 4, "grass_block")
        _plant_pine_or_willow(g, gx, 1, gz, kind="pine")
        g.set_block(gx + 2, 1, gz, "red_tulip")

    # --- 2. West Zhonghai Classic Beijing Multi-Courtyard Compound 2 (South of West Gate, (-275, +35)) ---
    g.fill(-335, 0, -8, -205, 0, 78, "smooth_stone")
    g.fill_hollow_box(-335, 1, -8, -205, 4, 78, "polished_andesite")
    g.fill_hollow_box(-335, 5, -8, -205, 5, 78, "deepslate_tiles")
    g.fill(-205, 1, 30, -205, 4, 38, "air")
    h2 = build_imperial_hall(
        g, cx=-270, cz=18, y_ground=0, half_w=22, half_d=10, wall_h=6, platform_h=2,
        roof_style="xieshan", roof_color="grey", two_story=True,
        wall_style="grey_courtyard", front_side="south", stair_sides=("south", "east"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, h2, mode="council")
    h2_w = build_imperial_hall(
        g, cx=-270, cz=56, y_ground=0, half_w=16, half_d=7, wall_h=5, platform_h=1,
        roof_style="yingshan", roof_color="grey",
        wall_style="grey_courtyard", front_side="north", stair_sides=("north", "south"),
        has_dragon_ramp=False, ridge_axis="x",
    )
    furnish_scholar_study_and_council(g, h2_w, mode="study")
    for gx, gz in [(-306, 38), (-234, 38)]:
        g.fill(gx - 4, 0, gz - 4, gx + 4, 0, gz + 4, "grass_block")
        _plant_pine_or_willow(g, gx, 1, gz, kind="crabapple")
        g.set_block(gx + 2, 1, gz, "pink_tulip")

    # --- 3. Nanhai West Shore Viewing Pavilion (海晏亭 at (-126, 330)) & Imperial Boathouse (游船船坞) ---
    px, pz = -126, 330
    g.draw_cylinder(px, pz, 0, 1, 9.0, "smooth_quartz")
    for k in range(8):
        ang = math.radians(k * 45 + 22.5)
        g.fill(int(round(px + math.cos(ang) * 6.5)), 2, int(round(pz + math.sin(ang) * 6.5)),
               int(round(px + math.cos(ang) * 6.5)), 7, int(round(pz + math.sin(ang) * 6.5)), "crimson_hyphae")
    g.set_block(px, 2, pz, "smooth_quartz")
    g.set_block(px, 3, pz, "potted_red_tulip")
    build_octagonal_pavilion_roof(g, px, pz, y_eave=8, radius=9.0, color="yellow_green", double_eave=False)

    # Traditional Wooden Imperial Boathouse jutting over Nanhai west cove (-118, 405)
    g.fill(-126, 0, 396, -104, 0, 414, "spruce_planks")
    g.fill(-118, -3, 399, -104, -1, 411, "water")
    g.fill(-118, 0, 399, -104, 0, 411, "air")
    for bx in (-124, -115, -106):
        g.fill(bx, 1, 397, bx, 5, 397, "red_terracotta")
        g.fill(bx, 1, 413, bx, 5, 413, "red_terracotta")
    build_chinese_roof(g, -125, 397, -105, 413, y_eave=6, style="juanpeng", color="grey", overhang=1, ridge_axis="x")

    # --- 4. East Shore Imperial Garden Halls & Long Scenic Covered Corridor (东岸长廊与丰泽东园) ---
    build_covered_corridor(g, 326, 165, 326, 395, y_floor=1, roof_color="grey")
    # Two serene lakeside East Garden Pavilions overlooking Yingtai Island!
    for gz in (225, 345):
        eg = build_imperial_hall(
            g, cx=316, cz=gz, y_ground=0, half_w=9, half_d=12, wall_h=5, platform_h=1,
            roof_style="xieshan", roof_color="grey",
            wall_style="grey_courtyard", front_side="west", stair_sides=("west",),
            has_dragon_ramp=False, ridge_axis="z",
        )
        furnish_scholar_study_and_council(g, eg, mode="study")

    # North-East Zhonghai Garden Pavilion overlooking Jin'ao Yudong Bridge & Wanshan Peninsula (+288, -468)
    nx, nz = 288, -468
    g.draw_cylinder(nx, nz, 0, 1, 9.0, "smooth_quartz")
    for k in range(8):
        ang = math.radians(k * 45 + 22.5)
        g.fill(int(round(nx + math.cos(ang) * 6.5)), 2, int(round(nz + math.sin(ang) * 6.5)),
               int(round(nx + math.cos(ang) * 6.5)), 7, int(round(nz + math.sin(ang) * 6.5)), "crimson_hyphae")
    build_octagonal_pavilion_roof(g, nx, nz, y_eave=8, radius=9.0, color="yellow", double_eave=False)
