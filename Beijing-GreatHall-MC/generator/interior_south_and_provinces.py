"""
Phase 4: South Wing Ceremonial Halls, Historic 118 Hall, NPC Standing Committee Hall,
South Courtyard Garden & ALL 34 Provincial / Municipal / SAR / Regional Halls!

Every single one of China's 34 provincial-level halls is built as a walkable, uniquely
decorated & furnished interior room with its own regional color palette, wall mural/screen,
carpet, conference/reception furniture, lighting & golden entrance plaque:
- Flagship Halls:
  * 国家接待厅 (State Reception Hall — South 1F, gilded checkerboard caissons & 4 palace chandeliers)
  * 118厅 (Historic Chairman Mao Study, Reception Parlor, Oval Conference Room & Rest Suite)
  * 全国人大常委会会议厅 (NPC Standing Committee Hall — tiered semi-circular legislator desks & voting rostrum)
  * 香港厅 (Hong Kong Hall — largest provincial hall, double-height Bauhinia purple-gold masterpiece!)
  * 澳门厅 (Macao Hall — Sino-Portuguese marble hall + indoor Chinese Four Seasons Garden with bridge & pond!)
  * 台湾厅 (Taiwan Hall — ocean-blue & gold Minnan arches, butterfly screens & Sun Moon Lake mural!)
  * Plus all 31 Mainland Provinces, Municipalities & Autonomous Regions (北京、天津、河北、山西、内蒙古、
    辽宁、吉林、黑龙江、上海、江苏、浙江、安徽、福建、江西、山东、河南、湖北、湖南、广东、广西、
    海南、重庆、四川、贵州、云南、西藏、陕西、甘肃、青海、宁夏、新疆)!
"""

from __future__ import annotations

import math
from typing import Dict, List, Tuple

from world_grid import WorldGrid


def _furnish_provincial_hall(
    g: WorldGrid,
    name: str,
    x0: int,
    z0: int,
    x1: int,
    z1: int,
    y_floor: int,
    y_ceil: int,
    door_side: str,
    theme: str,
    wall_blk: str,
    accent_blk: str,
    carpet_blk: str,
    trim_carpet: str,
    chair_blk: str,
    layout: str = "reception",
) -> None:
    """Build a bespoke walkable, richly decorated Provincial / Regional Hall with entrance plaque."""
    # Clear interior & build partition walls + finished floor + coffered ceiling
    g.fill(x0, y_floor + 1, z0, x1, y_ceil, z1, "air")
    g.fill(x0, y_floor, z0, x1, y_floor, z1, "birch_planks" if layout == "reception" else "smooth_quartz")
    g.fill_hollow_box(x0, y_floor + 1, z0, x1, y_ceil, z1, wall_blk)
    g.fill(x0, y_ceil, z0, x1, y_ceil, z1, "smooth_sandstone")

    cx = (x0 + x1) // 2
    cz = (z0 + z1) // 2
    w_x = x1 - x0
    w_z = z1 - z0

    # Decorative ceiling cornice & regional accent band
    g.fill_hollow_box(x0 + 1, y_ceil - 1, z0 + 1, x1 - 1, y_ceil - 1, z1 - 1, accent_blk)
    # Carpet with regional trim border
    if w_x >= 8 and w_z >= 8:
        g.fill(x0 + 2, y_floor + 1, z0 + 2, x1 - 2, y_floor + 1, z1 - 2, carpet_blk)
        g.fill(x0 + 2, y_floor + 1, z0 + 2, x1 - 2, y_floor + 1, z0 + 2, trim_carpet)
        g.fill(x0 + 2, y_floor + 1, z1 - 2, x1 - 2, y_floor + 1, z1 - 2, trim_carpet)
        g.fill(x0 + 2, y_floor + 1, z0 + 2, x0 + 2, y_floor + 1, z1 - 2, trim_carpet)
        g.fill(x1 - 2, y_floor + 1, z0 + 2, x1 - 2, y_floor + 1, z1 - 2, trim_carpet)

    # Carve grand double entrance doorway & mount golden text_display hall plaque!
    if door_side == "east":
        g.fill(x1 - 1, y_floor + 1, cz - 2, x1 + 1, y_floor + 5, cz + 2, "air")
        g.fill(x1, y_floor + 6, cz - 2, x1, y_floor + 6, cz + 2, "gold_block")
        g.add_text_display(x1 + 0.65, y_floor + 6.4, cz + 0.5, -90.0, name, "#FFD700", True, 2.0, 2.0, background=0xE03A0B0B)
        mural_face = "east"
        mural_pos = (x0 + 1, y_floor + 2, cz)
        mural_w = min(13, max(7, w_z - 6))
    elif door_side == "west":
        g.fill(x0 - 1, y_floor + 1, cz - 2, x0 + 1, y_floor + 5, cz + 2, "air")
        g.fill(x0, y_floor + 6, cz - 2, x0, y_floor + 6, cz + 2, "gold_block")
        g.add_text_display(x0 - 0.65, y_floor + 6.4, cz + 0.5, 90.0, name, "#FFD700", True, 2.0, 2.0, background=0xE03A0B0B)
        mural_face = "west"
        mural_pos = (x1 - 1, y_floor + 2, cz)
        mural_w = min(13, max(7, w_z - 6))
    elif door_side == "north":
        g.fill(cx - 2, y_floor + 1, z0 - 1, cx + 2, y_floor + 5, z0 + 1, "air")
        g.fill(cx - 2, y_floor + 6, z0, cx + 2, y_floor + 6, z0, "gold_block")
        g.add_text_display(cx + 0.5, y_floor + 6.4, z0 - 0.65, 180.0, name, "#FFD700", True, 2.0, 2.0, background=0xE03A0B0B)
        mural_face = "north"
        mural_pos = (cx, y_floor + 2, z1 - 1)
        mural_w = min(13, max(7, w_x - 6))
    else:  # south
        g.fill(cx - 2, y_floor + 1, z1 - 1, cx + 2, y_floor + 5, z1 + 1, "air")
        g.fill(cx - 2, y_floor + 6, z1, cx + 2, y_floor + 6, z1, "gold_block")
        g.add_text_display(cx + 0.5, y_floor + 6.4, z1 + 0.65, 0.0, name, "#FFD700", True, 2.0, 2.0, background=0xE03A0B0B)
        mural_face = "south"
        mural_pos = (cx, y_floor + 2, z0 + 1)
        mural_w = min(13, max(7, w_x - 6))

    # Regional Masterpiece Mural / Tapestry on the main focal wall opposite the doorway!
    mural_h = min(5, max(4, y_ceil - y_floor - 3))
    g.draw_framed_mural(mural_pos[0], mural_pos[1], mural_pos[2], width=mural_w, height=mural_h, facing=mural_face, theme=theme)

    # Interior Furnishing based on Hall layout (Horseshoe Diplomatic Reception vs Conference Oval Table)
    if layout == "conference" and w_x >= 10 and w_z >= 10:
        rx = min(4, w_x // 4)
        rz = min(4, w_z // 4)
        g.fill(cx - rx, y_floor + 1, cz - rz, cx + rx, y_floor + 1, cz + rz, "dark_oak_planks")
        g.fill(cx - rx + 1, y_floor + 2, cz - rz + 1, cx + rx - 1, y_floor + 2, cz + rz - 1, trim_carpet)
        g.set_block(cx, y_floor + 2, cz, "potted_white_tulip")
        for ox in range(-rx, rx + 1, 2):
            g.set_block(cx + ox, y_floor + 1, cz - rz - 1, f"{chair_blk}[facing=north]")
            g.set_block(cx + ox, y_floor + 1, cz + rz + 1, f"{chair_blk}[facing=south]")
        for oz in range(-rz, rz + 1, 2):
            g.set_block(cx - rx - 1, y_floor + 1, cz + oz, f"{chair_blk}[facing=west]")
            g.set_block(cx + rx + 1, y_floor + 1, cz + oz, f"{chair_blk}[facing=east]")
    else:
        # Classic Great Hall of the People Diplomatic Armchair Circle with Carved Tea Tables & Porcelain Vases!
        r_arm = min(4, max(2, min(w_x, w_z) // 3 - 1))
        for ox in range(-r_arm + 1, r_arm, 2):
            g.set_block(cx + ox, y_floor + 1, cz - r_arm, f"{chair_blk}[facing=north]")
            g.set_block(cx + ox, y_floor + 1, cz + r_arm, f"{chair_blk}[facing=south]")
        for oz in range(-r_arm + 1, r_arm, 2):
            g.set_block(cx - r_arm, y_floor + 1, cz + oz, f"{chair_blk}[facing=west]")
            g.set_block(cx + r_arm, y_floor + 1, cz + oz, f"{chair_blk}[facing=east]")
        # Central carved coffee table with porcelain teapot & fresh flowers
        g.fill(cx - 1, y_floor + 1, cz - 1, cx + 1, y_floor + 1, cz + 1, "dark_oak_slab[type=top]")
        g.set_block(cx, y_floor + 2, cz, "potted_red_tulip")

    # Corner porcelain vases / regional decorative pots
    for vx, vz in ((x0 + 2, z0 + 2), (x1 - 2, z0 + 2), (x0 + 2, z1 - 2), (x1 - 2, z1 - 2)):
        g.set_block(vx, y_floor + 1, vz, "decorated_pot")

    # Crystal / Golden Chandelier & Warm Corner Recessed Ceiling Lights
    g.draw_crystal_chandelier(cx, cz, y_ceiling=y_ceil, drop=min(3, max(2, (y_ceil - y_floor) // 3)), radius=1 if min(w_x, w_z) < 14 else 2, style="gold" if theme == "imperial" else "crystal")
    for lx in (x0 + 3, x1 - 3):
        for lz in (z0 + 3, z1 - 3):
            g.set_block(lx, y_ceil - 1, lz, "ochre_froglight")


def build_south_wing_and_all_34_provinces(g: WorldGrid) -> None:
    """
    Build:
    - South Central Courtyard Garden (南段中庭花园)
    - 1F State Reception Hall (国家接待厅 / 南大厅)
    - 1F Historic 118 Hall (118厅 — Mao Zedong's study, reception & conference suite!)
    - 2F NPC Standing Committee Grand Conference Hall (全国人大常委会会议厅)
    - Flagship Hong Kong Hall (香港厅 2F-3F double-height!), Macao Hall (澳门厅 1F + 四季厅!), Taiwan Hall (台湾厅!)
    - All remaining 31 Provincial, Municipal & Autonomous Region Halls (total = ALL 34!)
    - Full connecting ceremonial corridors & multi-floor vertical staircases!
    """
    print("  [Phase 4] Building South Courtyard, State Reception Hall, 118 Hall, Standing Committee & ALL 34 Provincial Halls...")

    # =========================================================================
    # 1. SOUTH CENTRAL COURTYARD GARDEN (南段中庭花园, X=-38..+38, Z=+122..+148, Y=5)
    # =========================================================================
    g.fill(-38, 5, 122, 38, 5, 148, "grass_block")
    # Cloistered white-marble walking paths around courtyard & central cross
    g.fill(-38, 5, 122, 38, 5, 124, "polished_diorite")
    g.fill(-38, 5, 146, 38, 5, 148, "polished_diorite")
    g.fill(-38, 5, 122, -36, 5, 148, "polished_diorite")
    g.fill(36, 5, 122, 38, 5, 148, "polished_diorite")
    g.fill(-38, 5, 134, 38, 5, 136, "smooth_quartz")
    g.fill(-2, 5, 122, 2, 5, 148, "smooth_quartz")
    # Central Lotus Fountain Pool (X=-10..+10, Z=129..141)
    g.fill(-10, 4, 129, 10, 5, 141, "water")
    g.fill_hollow_box(-11, 5, 128, 11, 6, 142, "smooth_quartz")
    g.fill(-1, 5, 134, 1, 7, 136, "chiseled_quartz_block")
    g.set_block(0, 8, 135, "sea_lantern")
    g.set_block(0, 9, 135, "water")
    for lz in (131, 139):
        for lx in (-7, -4, 4, 7):
            g.set_block(lx, 6, lz, "lily_pad")
    # Sculpted Courtyard Pines, Bamboo Groves, Stone Benches & Peony Flowerbeds
    for px in (-26, 26):
        for pz in (128, 142):
            g.fill(px, 6, pz, px, 11, pz, "spruce_log")
            g.draw_cylinder(px, pz, 10, 12, 2.2, "spruce_leaves")
            g.draw_cylinder(px, pz, 13, 13, 1.3, "spruce_leaves")
    for bx in (-33, -32, 32, 33):
        for bz in (126, 128, 142, 144):
            g.fill(bx, 6, bz, bx, 10, bz, "bamboo")
    for fx in (-20, -18, 18, 20):
        g.set_block(fx, 6, 131, "red_tulip")
        g.set_block(fx, 6, 139, "pink_tulip")
    # Courtyard entrance doors from 1F South Ring corridors (North/South/East/West)
    g.fill(-2, 6, 120, 2, 9, 122, "air")
    g.fill(-2, 6, 148, 2, 9, 150, "air")

    # =========================================================================
    # 2. 1F STATE RECEPTION HALL (国家接待厅 / 南大厅, X=-28..+28, Z=+150..+166, Y=5..14)
    # =========================================================================
    g.fill(-28, 6, 150, 28, 14, 166, "air")
    g.fill(-28, 5, 150, 28, 5, 166, "smooth_quartz")
    g.fill(-24, 6, 152, 24, 6, 164, "red_carpet")
    g.fill(-24, 6, 152, 24, 6, 152, "yellow_carpet")
    g.fill(-24, 6, 164, 24, 6, 164, "yellow_carpet")
    # Traditional Gilded Checkerboard Coffered Ceiling (沥粉贴金棋盘式藻井, Y=14)
    for x in range(-28, 29):
        for z in range(150, 167):
            if x % 4 == 0 or z % 4 == 0:
                g.set_block(x, 14, z, "gold_block")
            else:
                g.set_block(x, 14, z, "dark_prismarine" if (x // 4 + z // 4) % 2 == 0 else "red_terracotta")
    # 4 Palace-Lantern Crystal Chandeliers (四盏宫灯式水晶吊灯!)
    for lx in (-18, -6, 6, 18):
        g.draw_crystal_chandelier(lx, 158, y_ceiling=14, drop=3, radius=2, style="gold")
    # Grand Chinese Civilization Mural on North inner wall (Z=150) & Ambassadorial Credentials Reception Seats!
    g.draw_framed_mural(0, 7, 150, width=19, height=6, facing="south", theme="jiangshan", frame_blk="gold_block")
    for ax in (-12, -8, -4, 4, 8, 12):
        g.set_block(ax, 6, 154, "dark_oak_stairs[facing=north]")
        if abs(ax) in (6, 10):
            g.set_block(ax, 6, 154, "dark_oak_slab[type=top]")
    for sx in (-16, 16):
        for sz in (156, 158, 160):
            g.set_block(sx, 6, sz, f"dark_oak_stairs[facing={'west' if sx < 0 else 'east'}]")
    g.set_block(-2, 6, 155, "dark_oak_slab[type=top]")
    g.set_block(2, 6, 155, "dark_oak_slab[type=top]")
    g.set_block(0, 6, 155, "decorated_pot")
    g.set_block(0, 7, 155, "potted_red_tulip")
    g.add_text_display(0.5, 13.0, 165.4, 180.0, "国家接待厅 · 南大厅", color="#FFE45E", scale_x=2.8, scale_y=2.8, background=0xE05A0A0A)

    # =========================================================================
    # 3. 1F HISTORIC 118 HALL (118厅 — Southwest Wing, X=-79..-44, Z=+122..+162, Y=5..14)
    # =========================================================================
    g.fill(-79, 6, 122, -44, 14, 162, "air")
    g.fill(-79, 5, 122, -44, 5, 162, "spruce_planks")
    g.fill_hollow_box(-79, 6, 122, -44, 14, 162, "white_terracotta")
    # Open ceremonial doorways on East side (X=-44 -> West Courtyard Corridor) & North side (Z=122 -> North Ring Corridor)!
    g.fill(-45, 6, 138, -43, 10, 142, "air")
    g.fill(-44, 11, 138, -44, 11, 142, "gold_block")
    g.fill(-64, 6, 121, -60, 10, 123, "air")
    g.fill(-64, 11, 122, -60, 11, 122, "gold_block")
    # Partition 118 Hall into authentic 3-room Historic Suite:
    # (a) East Reception Parlor (X=-61..-45, Z=124..160) — cream armchairs, oval walnut table & grand carpet
    g.fill(-60, 6, 125, -46, 6, 159, "red_carpet")
    g.fill(-60, 6, 125, -46, 6, 125, "yellow_carpet")
    g.fill(-60, 6, 159, -46, 6, 159, "yellow_carpet")
    for rz in range(131, 154, 3):
        g.set_block(-58, 6, rz, "birch_stairs[facing=west]")
        g.set_block(-48, 6, rz, "birch_stairs[facing=east]")
    g.fill(-55, 6, 137, -51, 6, 147, "dark_oak_planks")  # Historic Oval Walnut Conference Table!
    g.fill(-54, 7, 138, -52, 7, 146, "green_carpet")
    g.set_block(-53, 7, 142, "potted_white_tulip")
    g.draw_crystal_chandelier(-53, 142, y_ceiling=14, drop=3, radius=2, style="crystal")
    # (b) Northwest Historic Leader Study & Library (X=-78..-62, Z=123..141) — floor-to-ceiling bookshelves & desk!
    g.fill(-62, 6, 122, -62, 14, 162, "spruce_planks")
    g.fill(-62, 6, 130, -62, 9, 134, "air")  # door to study
    g.fill(-62, 6, 148, -62, 9, 152, "air")  # door to rest chamber
    g.fill(-78, 6, 142, -62, 14, 142, "spruce_planks")
    g.fill(-78, 6, 123, -63, 11, 123, "bookshelf")  # full library wall!
    g.fill(-78, 6, 124, -78, 11, 141, "bookshelf")
    g.fill(-72, 6, 131, -68, 6, 134, "dark_oak_planks")  # Leader's study desk
    g.set_block(-70, 7, 132, "lectern[facing=east,has_book=true]")
    g.set_block(-73, 6, 132, "spruce_stairs[facing=west]")
    g.draw_crystal_chandelier(-70, 132, y_ceiling=14, drop=3, radius=1, style="crystal")
    # (c) Southwest Quiet Rest Chamber (X=-78..-62, Z=143..161)
    g.fill(-76, 6, 145, -64, 6, 159, "white_carpet")
    g.fill(-75, 6, 150, -71, 6, 154, "red_wool")  # historic rest bed
    g.fill(-75, 7, 150, -74, 7, 154, "white_carpet")
    g.set_block(-66, 6, 149, "decorated_pot")
    g.draw_crystal_chandelier(-70, 152, y_ceiling=14, drop=3, radius=1, style="crystal")
    g.add_text_display(-43.3, 11.4, 140.5, -90.0, "118厅 · 历史纪念厅", color="#FFE45E", scale_x=2.2, scale_y=2.2, background=0xE05A0A0A)

    # =========================================================================
    # 4. 2F/3F NPC STANDING COMMITTEE GRAND CONFERENCE HALL (全国人大常委会会议厅)
    #    South Wing Center (X=-38..+38, Z=+150..+166, Y=15..28)
    # =========================================================================
    g.fill(-38, 16, 150, 38, 29, 166, "air")
    g.fill(-38, 15, 150, 38, 15, 166, "smooth_quartz")
    g.fill(-36, 16, 151, 36, 16, 165, "red_carpet")
    # Presidium Podium on North side (Z=151..154, X=-12..+12) + National Emblem!
    g.fill(-12, 16, 151, 12, 16, 154, "dark_oak_planks")
    g.set_block(0, 17, 154, "lectern[facing=south,has_book=true]")
    g.draw_national_emblem(cx=0, cy=22, cz=150, facing="south", radius=3)
    # Semi-Circular Tiered Legislator Desks with Electronic Voting Consoles!
    for r_idx, rad in enumerate((7.5, 11.5, 15.5, 19.5)):
        ry = 16 + (r_idx // 2)
        for deg in range(15, 166, 4):
            a = math.radians(deg)
            dx = int(round(math.cos(a) * rad * 1.45))
            dz = int(round(math.sin(a) * rad * 0.55))
            bx, bz = dx, 153 + dz
            if -35 <= bx <= 35 and 155 <= bz <= 164:
                g.fill(bx, 16, bz, bx, ry, bz, "dark_oak_planks")
                g.set_block(bx, ry + 1, bz, "spruce_stairs[facing=south]")
    # Bright modern circular coffered lighting over Standing Committee Hall (Y=29)
    g.fill(-38, 29, 150, 38, 29, 166, "smooth_sandstone")
    for lx in (-24, -12, 0, 12, 24):
        g.draw_crystal_chandelier(lx, 158, y_ceiling=29, drop=3, radius=2, style="crystal")
    g.add_text_display(0.5, 26.8, 150.6, 0.0, "全国人大常委会会议厅", color="#FFE45E", scale_x=2.6, scale_y=2.6, background=0xE05A0A0A)

    # =========================================================================
    # 5. FLAGSHIP SAR HALLS: HONG KONG HALL (香港厅), MACAO HALL (澳门厅) & TAIWAN HALL (台湾厅)!
    # =========================================================================
    # (A) MACAO HALL (澳门厅, 1F SE Corner X=56..98, Z=108..164, Y=5..14):
    #     Iconic Sino-Portuguese Fusion: West half = Western Marble Hall + 《濠江景色》,
    #     East half = Indoor Chinese Four Seasons Garden (四季厅) with arched bridge, koi pond & pavilion!
    _furnish_provincial_hall(
        g, "澳门厅", 56, 108, 78, 162, y_floor=5, y_ceil=14, door_side="west",
        theme="ocean", wall_blk="smooth_quartz", accent_blk="gold_block",
        carpet_blk="blue_carpet", trim_carpet="yellow_carpet", chair_blk="birch_stairs", layout="reception",
    )
    # Adjoining Chinese Four Seasons Garden (四季厅, X=79..98, Z=110..160, Y=5..14)
    g.fill(79, 6, 110, 98, 14, 160, "air")
    g.fill(79, 5, 110, 98, 5, 160, "smooth_quartz")
    g.fill(78, 6, 132, 79, 10, 138, "air")  # moon-gate archway between Macao Main Hall & Four Seasons Garden!
    g.fill(83, 4, 122, 94, 5, 148, "water")  # indoor garden pond!
    g.fill_hollow_box(82, 5, 121, 95, 6, 149, "smooth_quartz")
    # Graceful Chinese stone footbridge arching across indoor pond (Z=134..136)
    g.fill(82, 6, 134, 95, 6, 136, "smooth_quartz_slab[type=top]")
    g.fill(86, 7, 134, 91, 7, 136, "smooth_quartz")
    g.fill(83, 7, 133, 94, 7, 133, "diorite_wall")
    g.fill(83, 7, 137, 94, 7, 137, "diorite_wall")
    for bz in (114, 116, 154, 156):
        g.fill(84, 6, bz, 84, 11, bz, "bamboo")
        g.fill(93, 6, bz, 93, 11, bz, "bamboo")
    for lz in (118, 135, 152):
        g.set_block(88, 14, lz, "sea_lantern")
    g.add_text_display(79.6, 11.2, 135.5, -90.0, "澳门厅 · 四季厅", color="#7CE8FF", scale_x=1.8, scale_y=1.8, background=0xE0103248)

    # (B) HONG KONG HALL (香港厅 — LARGEST Provincial Hall, 2F-3F Double-Height SE Corner!)
    #     X=56..98, Z=108..162, Y=15..31 -> Purple-Gold Bauhinia Motif + 3F Mezzanine + Victoria Harbour Mural!
    g.fill(56, 16, 108, 98, 31, 162, "air")
    g.fill(56, 15, 108, 98, 15, 162, "smooth_quartz")
    g.fill_hollow_box(56, 16, 108, 98, 31, 162, "white_terracotta")
    # 3F Mezzanine overlooking Hong Kong Hall (West & North rim at Y=23)
    g.fill(57, 23, 109, 64, 23, 161, "smooth_quartz")
    g.fill(64, 24, 110, 64, 24, 160, "diorite_wall")
    # Signature Hong Kong Purple-Gold Bauhinia Carpet!
    g.fill(62, 16, 114, 94, 16, 156, "purple_carpet")
    g.fill(62, 16, 114, 94, 16, 114, "yellow_carpet")
    g.fill(62, 16, 156, 94, 16, 156, "yellow_carpet")
    # Bauhinia 5-petal golden floral medallion at exact center (X=78, Z=135)
    for dx in range(-4, 5):
        for dz in range(-4, 5):
            if 1.5 <= math.hypot(dx, dz) <= 4.2 and math.cos(math.atan2(dz, dx) * 5.0) > 0.15:
                g.set_block(78 + dx, 16, 135 + dz, "magenta_carpet")
    g.set_block(78, 16, 135, "yellow_carpet")
    # Monumental Victoria Harbour Tapestry on East Wall (X=97)
    g.draw_framed_mural(97, 17, 135, width=25, height=9, facing="west", theme="modern", frame_blk="gold_block")
    # Grand Conference & Reception Seating Ring
    for hz in range(122, 149, 3):
        g.set_block(68, 16, hz, "birch_stairs[facing=west]")
        g.set_block(88, 16, hz, "birch_stairs[facing=east]")
    g.fill(74, 16, 126, 82, 16, 144, "dark_oak_planks")
    g.fill(75, 17, 127, 81, 17, 143, "purple_carpet")
    # Grand doorways from SE Wing 2F & 3F corridors + Giant Crystal Chandeliers!
    g.fill(55, 16, 132, 57, 21, 138, "air")
    g.fill(55, 24, 132, 57, 29, 138, "air")
    for lz in (122, 135, 148):
        g.draw_crystal_chandelier(78, lz, y_ceiling=31, drop=4, radius=2, style="crystal")
    g.add_text_display(55.3, 22.0, 135.5, 90.0, "香港厅", color="#FFE45E", scale_x=2.8, scale_y=2.8, background=0xE04E105A)

    # (C) TAIWAN HALL (台湾厅 — Signature Ocean-Blue & Sunlit-Gold Hall, NE Link 2F, X=58..92, Z=-102..-74, Y=15..22)
    _furnish_provincial_hall(
        g, "台湾厅", 58, -102, 92, -74, y_floor=15, y_ceil=22, door_side="west",
        theme="ocean", wall_blk="light_blue_terracotta", accent_blk="gold_block",
        carpet_blk="light_blue_carpet", trim_carpet="yellow_carpet", chair_blk="birch_stairs", layout="reception",
    )
    # Iconic Taiwan Butterfly Carved Lattice Screens flanking entrance & White Marble Statues!
    for bz in (-93, -83):
        g.fill(62, 16, bz, 62, 20, bz + 1, "yellow_stained_glass_pane")
        g.set_block(62, 18, bz, "gold_block")
    g.set_block(86, 16, -96, "smooth_quartz")
    g.set_block(86, 17, -96, "chiseled_quartz_block")
    g.set_block(86, 18, -96, "smooth_quartz")
    g.set_block(86, 16, -80, "smooth_quartz")
    g.set_block(86, 17, -80, "chiseled_quartz_block")
    g.set_block(86, 18, -80, "smooth_quartz")

    # =========================================================================
    # 6. BROAD CEREMONIAL MARBLE CORRIDORS & MULTI-FLOOR STAIRCASES IN NE / SE / SOUTH WINGS
    # =========================================================================
    # Spine Corridors along X=43..57 in NE Link (Z=-106..-42) and SE Link (Z=+42..+106) on 1F, 2F, 3F!
    for za, zb in ((-106, -42), (42, 106)):
        for fy, cy in ((5, 14), (15, 22), (23, 31)):
            g.fill(43, fy + 1, za, 57, cy, zb, "air")
            g.fill(43, fy, za, 57, fy, zb, "smooth_quartz")
            g.fill(47, fy + 1, za, 53, fy + 1, zb, "red_carpet")
            g.fill(46, fy + 1, za, 46, fy + 1, zb, "yellow_carpet")
            g.fill(54, fy + 1, za, 54, fy + 1, zb, "yellow_carpet")
            for cz in range(za + 6, zb - 2, 10):
                g.set_block(50, cy, cz, "ochre_froglight")
    # South Courtyard Perimeter Ring Corridors (North Z=116..120, East X=41..55, West X=-43..-40) on 1F, 2F, 3F!
    for fy, cy in ((5, 14), (15, 22), (23, 31)):
        # East-West North Courtyard Corridor (Z=116..120, X=-78..+55)
        g.fill(-78, fy + 1, 116, 55, cy, 120, "air")
        g.fill(-78, fy, 116, 55, fy, 120, "smooth_quartz")
        g.fill(-76, fy + 1, 117, 53, fy + 1, 119, "red_carpet")
        # North-South East Courtyard Corridor (X=41..55, Z=106..162)
        g.fill(41, fy + 1, 106, 55, cy, 162, "air")
        g.fill(41, fy, 106, 55, fy, 162, "smooth_quartz")
        g.fill(46, fy + 1, 106, 51, fy + 1, 160, "red_carpet")
        # North-South West Courtyard Cloister Corridor (X=-43..-40, Z=116..162) overlooking Garden!
        g.fill(-43, fy + 1, 116, -40, cy, 162, "air")
        g.fill(-43, fy, 116, -40, fy, 162, "smooth_quartz")
        g.fill(-42, fy + 1, 118, -41, fy + 1, 160, "red_carpet")
        # Connect East & West Corridors directly into State Reception Hall (1F) / NPC Standing Committee (2F)!
        if fy in (5, 15):
            g.fill(28, fy + 1, 155, 42, fy + 6, 161, "air")
            g.fill(-41, fy + 1, 155, -28, fy + 6, 161, "air")
        for lx in range(-72, 54, 12):
            g.set_block(lx, cy, 118, "ochre_froglight")
        for lz in range(110, 160, 10):
            g.set_block(48, cy, lz, "ochre_froglight")
            g.set_block(-41, cy, lz, "ochre_froglight")
    # Re-open Underground Basement (地下一层) Stairwell access in NE & SE 1F Corridors with clean marble guardrails!
    g.fill(48, 5, -96, 52, 8, -87, "air")
    g.draw_staircase(50, -96, -5, 5, width=4, ascend_dir="south", stair_blk="stone_brick_stairs", solid_blk="stone_bricks", carpet_blk=None, railing_blk="iron_bars")
    g.fill(47, 6, -96, 47, 6, -87, "diorite_wall")
    g.fill(53, 6, -96, 53, 6, -87, "diorite_wall")
    g.fill(47, 6, -97, 53, 6, -97, "diorite_wall")
    g.fill(48, 5, 87, 52, 8, 96, "air")
    g.draw_staircase(50, 96, -5, 5, width=4, ascend_dir="north", stair_blk="stone_brick_stairs", solid_blk="stone_bricks", carpet_blk=None, railing_blk="iron_bars")
    g.fill(47, 6, 87, 47, 6, 96, "diorite_wall")
    g.fill(53, 6, 87, 53, 6, 96, "diorite_wall")
    g.fill(47, 6, 97, 53, 6, 97, "diorite_wall")
    # Vertical Staircases in South Ring (X=43, Z=148..158) climbing 1F -> 2F -> 3F!
    g.draw_staircase(43, 158, 5, 15, width=4, ascend_dir="north", stair_blk="smooth_quartz_stairs", solid_blk="smooth_quartz", railing_blk="diorite_wall")
    g.draw_staircase(43, 142, 15, 23, width=4, ascend_dir="north", stair_blk="smooth_quartz_stairs", solid_blk="smooth_quartz", railing_blk="diorite_wall")

    # =========================================================================
    # 7. ALL REMAINING 31 PROVINCIAL, MUNICIPAL & AUTONOMOUS REGION HALLS!
    #    (31 + 香港厅 + 澳门厅 + 台湾厅 = COMPLETE 34 PROVINCIAL-LEVEL HALLS OF CHINA!)
    # =========================================================================
    # Each entry: (name, x0, z0, x1, z1, floor_y, ceil_y, door_side, theme, wall, accent, carpet, trim, chair, layout)
    provinces_31: List[Tuple] = [
        # --- SE LINK 1F (Y=5..14): 4 Halls ---
        ("北京厅", 58, 44, 92, 72, 5, 14, "west", "imperial", "red_terracotta", "gold_block", "red_carpet", "yellow_carpet", "dark_oak_stairs", "reception"),
        ("上海厅", 58, 74, 92, 102, 5, 14, "west", "modern", "white_terracotta", "gold_block", "blue_carpet", "white_carpet", "birch_stairs", "conference"),
        ("广东厅", 18, 44, 42, 72, 5, 14, "east", "floral", "smooth_sandstone", "gold_block", "green_carpet", "yellow_carpet", "spruce_stairs", "reception"),
        ("湖南厅", 18, 74, 42, 102, 5, 14, "east", "landscape", "white_terracotta", "red_terracotta", "red_carpet", "yellow_carpet", "crimson_stairs", "reception"),
        # --- SE LINK 2F (Y=15..22): 4 Halls ---
        ("天津厅", 58, 44, 92, 72, 15, 22, "west", "ocean", "white_terracotta", "cyan_terracotta", "cyan_carpet", "yellow_carpet", "birch_stairs", "conference"),
        ("江苏厅", 58, 74, 92, 102, 15, 22, "west", "bamboo", "smooth_quartz", "dark_prismarine", "light_blue_carpet", "white_carpet", "spruce_stairs", "reception"),
        ("浙江厅", 18, 44, 42, 72, 15, 22, "east", "landscape", "smooth_quartz", "emerald_block", "green_carpet", "white_carpet", "birch_stairs", "reception"),
        ("福建厅", 18, 74, 42, 102, 15, 22, "east", "ocean", "smooth_sandstone", "orange_terracotta", "red_carpet", "yellow_carpet", "spruce_stairs", "reception"),
        # --- SE LINK 3F (Y=23..31): 4 Halls ---
        ("山东厅", 58, 44, 92, 72, 23, 31, "west", "imperial", "smooth_sandstone", "gold_block", "orange_carpet", "yellow_carpet", "dark_oak_stairs", "conference"),
        ("湖北厅", 58, 74, 92, 102, 23, 31, "west", "landscape", "white_terracotta", "gold_block", "red_carpet", "yellow_carpet", "spruce_stairs", "reception"),
        ("四川厅", 18, 44, 42, 72, 23, 31, "east", "bamboo", "smooth_sandstone", "bamboo_planks", "red_carpet", "green_carpet", "crimson_stairs", "reception"),
        ("重庆厅", 18, 74, 42, 102, 23, 31, "east", "landscape", "orange_terracotta", "gold_block", "red_carpet", "orange_carpet", "dark_oak_stairs", "conference"),

        # --- NE LINK 1F (Y=5..14): 4 Halls ---
        ("河北厅", 58, -102, 92, -74, 5, 14, "west", "imperial", "smooth_sandstone", "gold_block", "red_carpet", "yellow_carpet", "spruce_stairs", "conference"),
        ("河南厅", 58, -72, 92, -44, 5, 14, "west", "imperial", "yellow_terracotta", "gold_block", "orange_carpet", "yellow_carpet", "dark_oak_stairs", "reception"),
        ("安徽厅", 18, -102, 42, -74, 5, 14, "east", "landscape", "smooth_quartz", "polished_deepslate", "gray_carpet", "white_carpet", "dark_oak_stairs", "reception"),
        ("江西厅", 18, -72, 42, -44, 5, 14, "east", "landscape", "white_terracotta", "cyan_terracotta", "blue_carpet", "white_carpet", "birch_stairs", "reception"),
        # --- NE LINK 2F (Y=15..22): 3 Halls (+ Taiwan Hall flagship already at 58,-102..92,-74!) ---
        ("山西厅", 58, -72, 92, -44, 15, 22, "west", "imperial", "brown_terracotta", "gold_block", "red_carpet", "yellow_carpet", "dark_oak_stairs", "conference"),
        ("陕西厅", 18, -102, 42, -74, 15, 22, "east", "silkroad", "smooth_sandstone", "red_terracotta", "red_carpet", "orange_carpet", "dark_oak_stairs", "reception"),
        ("广西厅", 18, -72, 42, -44, 15, 22, "east", "landscape", "white_terracotta", "emerald_block", "lime_carpet", "white_carpet", "birch_stairs", "reception"),
        # --- NE LINK 3F (Y=23..31): 4 Halls ---
        ("辽宁厅", 58, -102, 92, -74, 23, 31, "west", "modern", "white_terracotta", "blue_terracotta", "blue_carpet", "yellow_carpet", "spruce_stairs", "conference"),
        ("吉林厅", 58, -72, 92, -44, 23, 31, "west", "snow", "smooth_quartz", "light_blue_terracotta", "white_carpet", "light_blue_carpet", "birch_stairs", "reception"),
        ("黑龙江厅", 18, -102, 42, -74, 23, 31, "east", "snow", "smooth_quartz", "cyan_terracotta", "light_blue_carpet", "white_carpet", "spruce_stairs", "conference"),
        ("海南厅", 18, -72, 42, -44, 23, 31, "east", "ocean", "smooth_sandstone", "cyan_concrete", "cyan_carpet", "yellow_carpet", "birch_stairs", "reception"),

        # --- SOUTH RING WEST & NORTH WINGS (2F & 3F + 1F North Courtyard): 8 Iconic Western & Ethnic Halls! ---
        ("西藏厅", -79, 122, -44, 141, 15, 22, "east", "snow", "red_terracotta", "gold_block", "red_carpet", "yellow_carpet", "crimson_stairs", "reception"),
        ("新疆厅", -79, 143, -44, 162, 15, 22, "east", "silkroad", "smooth_sandstone", "cyan_glazed_terracotta", "orange_carpet", "cyan_carpet", "spruce_stairs", "reception"),
        ("内蒙古厅", -79, 122, -44, 141, 23, 31, "east", "landscape", "white_terracotta", "blue_concrete", "blue_carpet", "white_carpet", "birch_stairs", "reception"),
        ("云南厅", -79, 143, -44, 162, 23, 31, "east", "floral", "white_terracotta", "emerald_block", "green_carpet", "pink_carpet", "spruce_stairs", "reception"),
        ("贵州厅", -36, 105, -2, 115, 5, 14, "south", "landscape", "white_terracotta", "dark_prismarine", "cyan_carpet", "white_carpet", "spruce_stairs", "reception"),
        ("甘肃厅", 2, 105, 38, 115, 5, 14, "south", "silkroad", "smooth_sandstone", "orange_terracotta", "orange_carpet", "yellow_carpet", "dark_oak_stairs", "conference"),
        ("青海厅", -36, 105, -2, 115, 15, 22, "south", "snow", "smooth_quartz", "light_blue_concrete", "light_blue_carpet", "yellow_carpet", "birch_stairs", "reception"),
        ("宁夏厅", 2, 105, 38, 115, 15, 22, "south", "silkroad", "white_terracotta", "green_terracotta", "green_carpet", "yellow_carpet", "spruce_stairs", "conference"),
    ]

    for spec in provinces_31:
        _furnish_provincial_hall(g, *spec)

    # Extra signature regional touches!
    # Tibet Hall (西藏厅): Auspicious golden Tibetan pillar & ceremonial Thangka altar candles!
    g.set_block(-61, 16, 131, "gold_block")
    g.set_block(-61, 17, 131, "ochre_froglight")
    # Xinjiang Hall (新疆厅): Silk-road glowing Aywan skylight dome accent!
    g.fill(-64, 22, 149, -58, 22, 155, "yellow_stained_glass")
    g.fill(-63, 22, 150, -59, 22, 154, "ochre_froglight")
    # Anhui Hall (安徽厅): Classic Huangshan Welcome Pine (迎客松) sculpted miniature display!
    g.set_block(24, 6, -88, "spruce_log")
    g.set_block(24, 7, -88, "spruce_log")
    g.fill(24, 8, -89, 26, 8, -87, "spruce_leaves")

    # 3F South Ring North Gallery — NPC Deputies Reading Library & Archive Lounge (代表阅览室, X=-36..+38, Z=105..115, Y=23..31)
    g.fill(-36, 24, 105, 38, 31, 115, "air")
    g.fill(-36, 23, 105, 38, 23, 115, "birch_planks")
    g.fill(-35, 24, 105, 37, 29, 105, "bookshelf")
    for rx in range(-28, 30, 8):
        g.fill(rx - 1, 24, 109, rx + 1, 24, 111, "dark_oak_planks")
        g.set_block(rx, 25, 110, "lectern[facing=south,has_book=true]")
        g.set_block(rx, 31, 110, "ochre_froglight")
    g.add_text_display(0.5, 29.8, 115.6, 0.0, "全国人大代表阅览室", color="#FFD700", scale_x=2.2, scale_y=2.2)

    # Accessible Roof Maintenance Staircase from 3F SE Corridor (X=48, Z=48..59) up to Panoramic Glazed-Tile Roof Terrace (Y=34)!
    g.draw_staircase(48, 48, 23, 34, width=4, ascend_dir="south", stair_blk="smooth_quartz_stairs", solid_blk="smooth_quartz", railing_blk="diorite_wall")
    g.fill(46, 33, 57, 50, 37, 60, "air")  # roof penthouse exit opening SOUTH onto open SE roof!
    g.fill_hollow_box(45, 34, 47, 51, 38, 60, "smooth_sandstone", roof="smooth_stone")
    g.fill(47, 34, 60, 49, 36, 60, "air")  # door out onto panoramic roof!
