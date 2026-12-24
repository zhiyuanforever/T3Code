"""
Phase 2: 1:1 10,000-Seat Grand Auditorium (万人大礼堂 — The Crown Jewel Interior!).

Authentic 1:1 Engineering & Interior Aesthetics:
- Footprint: 76m N-S (Z in [-38, +38]) x 60m+ E-W (X in [-92, +12]), 33m Clear Dome Height (Y=5..38)
- ZERO interior supporting columns (大跨度无柱穹隆顶)!
- Fan-shaped seating geometry (扇形平面) radiating eastward from the West Presidium Stage:
  - Presidium Stage (主席台, X=-92..-66, Z=-20..+20):
    * 5 tiered rows of dark-mahogany & red-velvet leader desks with gold microphones & porcelain cups
    * Central Speaker's Rostrum (发言讲台) at X=-68, Z=0
    * Towering crimson velvet curtain backdrop (Y=9..27)
    * 10 Symmetrical Vibrant Red Flags (10面鲜艳红旗, 5 left + 5 right)
    * Colossal Glowing National Emblem (巨型中华人民共和国国徽) high above center stage!
  - 1F Stalls (一层池座, X=-62..+10): sloped floor Y=5..11, curved radial rows of burgundy seats + 6 radial red-carpet aisles!
  - 2F Cantilevered Balcony (二层挑台楼座, X=-30..+11, Y=15..21): sweeping horseshoe balcony with cream-and-gold parapet rail & crimson seats!
  - 3F Cantilevered Upper Balcony (三层高座, X=-18..+11, Y=23..28): panoramic top balcony!
- "Water-and-Sky-as-One" (水天一色) smooth curved acoustic cove walls seamlessly joining the giant dome!
- Iconic Dome Ceiling Masterpiece (centered at X=-38, Z=0, Y=38):
  - Colossal 12m Glowing Red 5-Pointed Star (巨型红色五角星灯)
  - Golden Sunflower Petal Ring (鎏金葵花环) + Radiating Golden Light Rays (70道光芒意象)
  - 3 Concentric Rippling Water-Wave Recessed Cove Light Rings (三层水波式暗灯槽)
  - Hundreds of sparkling "Starry Sky" Pin-Lights (500盏满天星灯)!
- Flanking acoustic foyers, VIP backstage lounge corridors & broadcast control gallery!
"""

from __future__ import annotations

import math

import numpy as np

from world_grid import WorldGrid


def _fan_half_width(x: int) -> float:
    """
    Authentic fan-shaped half-width of the 10,000-Seat Grand Auditorium:
    Narrows gracefully toward the West Presidium Stage (22m half-width at X=-92)
    and opens majestically eastward (39m half-width = 78m wide at X=+10)!
    """
    t = max(0.0, min(1.0, (x - (-92)) / 102.0))
    return 22.0 + 17.5 * (t ** 0.82)


def _point_in_star5(dx: float, dz: float, r_outer: float, r_inner: float) -> bool:
    """Exact geometric test for a crisp 5-pointed star centered at (0, 0), pointing East (+X)."""
    r = math.hypot(dx, dz)
    if r > r_outer:
        return False
    if r <= r_inner:
        return True
    angle = math.atan2(dz, dx)  # 0 points +X (East, toward audience!)
    # Fold into 72-degree (2*pi/5) sector
    sector = 2.0 * math.pi / 5.0
    a = (angle % sector)
    if a > sector / 2.0:
        a = sector - a
    # Linear edge from (r_outer, 0) to (r_inner, sector/2)
    x1, y1 = r_outer, 0.0
    x2, y2 = r_inner * math.cos(sector / 2.0), r_inner * math.sin(sector / 2.0)
    px, py = r * math.cos(a), r * math.sin(a)
    # Cross product test: inside if (x2-x1)*(py-y1) - (y2-y1)*(px-x1) >= 0
    return (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1) >= -0.05


def build_grand_auditorium(g: WorldGrid) -> None:
    """Sculpt the complete 1:1 10,000-Seat Grand Auditorium (万人大礼堂)."""
    print("  [Phase 2] Sculpting 10,000-Seat Grand Auditorium (Fan Seating, Stage, 10 Flags & Star Dome)...")

    # 1. Flanking Side Foyers & Backstage Corridors (inside Auditorium block, outside fan walls!)
    # Clear entire interior shell first cleanly from Y=6..40
    g.fill(-101, 6, -50, 14, 40, 50, "air")
    g.fill(-101, 5, -50, 14, 5, 50, "smooth_quartz")

    # Build acoustic side foyer floors (1F=5, 2F=15, 3F=23) outside the fan envelope
    for x in range(-101, 15):
        hw = int(round(_fan_half_width(x)))
        for z in range(-50, 51):
            if abs(z) >= hw + 2:
                g.set_block(x, 15, z, "smooth_sandstone")
                g.set_block(x, 23, z, "smooth_sandstone")
                g.set_block(x, 32, z, "smooth_sandstone")
                # Warm red foyer carpet along perimeter corridors
                if abs(z) in (hw + 4, hw + 5, hw + 6):
                    g.set_block(x, 6, z, "red_carpet")
                    g.set_block(x, 16, z, "red_carpet")
                    g.set_block(x, 24, z, "red_carpet")
                if x % 8 == 0 and abs(z) == hw + 5:
                    g.set_block(x, 14, z, "ochre_froglight")
                    g.set_block(x, 22, z, "ochre_froglight")
                    g.set_block(x, 31, z, "ochre_froglight")

    # Backstage VIP corridor behind stage (X=-101..-94, Z=-40..+40)
    g.fill(-101, 15, -48, -94, 15, 48, "smooth_sandstone")
    g.fill(-101, 23, -48, -94, 23, 48, "smooth_sandstone")
    g.fill(-100, 6, -34, -96, 6, 34, "red_carpet")
    for bz in range(-36, 37, 8):
        g.set_block(-98, 14, bz, "ochre_froglight")
        g.set_block(-98, 22, bz, "ochre_froglight")

    # 2. Fan-Shaped Acoustic Inner Walls & "Water-and-Sky-as-One" Curved Dome (水天一色圆角穹顶!)
    dome_cx = -38.0
    dome_cz = 0.0
    dome_rx = 56.0  # covers X=-94..+14
    dome_rz = 43.0  # covers Z=-43..+43

    # Vectorized dome & curved acoustic coved walls (ultra-fast & silky smooth!)
    xs = np.arange(-94, 15, dtype=np.float32)
    zs = np.arange(-44, 45, dtype=np.float32)
    zz, xx = np.meshgrid(zs, xs, indexing="ij")  # shape (89, 109)

    hw_arr = 22.0 + 17.5 * np.clip((xx + 92.0) / 102.0, 0.0, 1.0) ** 0.82
    abs_z = np.abs(zz)

    # Side curved acoustic fan walls: smooth pale celadon-cream acoustic fluted panels!
    for x_i, x in enumerate(range(-94, 15)):
        hw = int(round(_fan_half_width(x)))
        for sign in (-1, 1):
            for y in range(6, 31):
                # Smooth inward curve starting above Y=24 for "水天一色" cove transition!
                inward = 0
                if y >= 25:
                    t_cove = (y - 24) / 7.0
                    inward = int(round(3.5 * (t_cove ** 1.6)))
                wz = sign * (hw - inward)
                # Acoustic pale-celadon/ivory fluted wall paneling with golden dado trim
                if y in (6, 7, 15, 23):
                    blk = "smooth_sandstone"
                elif y == 14 or y == 22:
                    blk = "gold_block" if (x % 2 == 0) else "smooth_quartz"
                elif x % 4 == 0:
                    blk = "quartz_pillar"
                else:
                    blk = "white_terracotta" if (y % 2 == 0) else "smooth_quartz"
                g.set_block(x, y, wz, blk)
                g.set_block(x, y, wz + sign, "smooth_sandstone")
                # Subtle warm architectural wall sconce lighting
                if y in (12, 20, 27) and x % 10 == 0:
                    g.set_block(x, y, wz - sign, "ochre_froglight")
            # Carve side entrance doorways into Auditorium from side foyers (1F, 2F, 3F)
            if x in (-56, -34, -12, 4):
                for fy_door in (6, 16, 24):
                    if fy_door == 6 or x >= -24:
                        g.fill(x - 1, fy_door, sign * (hw - 1), x + 1, fy_door + 3, sign * (hw + 2), "air")

    # Sculpt the colossal 33m-high Domed Ceiling (Y=30..39) with:
    # - 12m Glowing Red 5-Pointed Star (center X=-38, Z=0, Y=38)
    # - Golden Sunflower Petal Ring (radius 7..10m) & 70-ray radiating golden ribs!
    # - 3 Concentric Rippling Water-Wave Recessed Cove Light Rings (radii 14, 24, 34m)!
    # - Hundreds of Starry-Sky Pin-Lights (满天星灯)!
    for z in range(-44, 45):
        for x in range(-94, 15):
            hw = _fan_half_width(x)
            if abs(z) > hw + 1.5:
                continue
            dx = x - dome_cx
            dz = z - dome_cz
            ellip_r = math.hypot(dx / dome_rx, dz / dome_rz)
            if ellip_r > 1.06:
                continue
            # Smooth vaulted dome profile rising from Y=30 at edges to Y=38 at center!
            dome_h = 38.4 - 8.2 * (ellip_r ** 1.85)
            # Add 3 concentric rippling water-wave step coves!
            r_circ = math.hypot(dx, dz)
            wave_step = 0
            is_cove_light = False
            for wr in (14.5, 24.5, 34.5):
                if abs(r_circ - wr) < 0.85:
                    is_cove_light = True
                if r_circ > wr:
                    wave_step += 1
            cy = int(round(dome_h)) - (wave_step // 2)
            cy = max(30, min(39, cy))

            # Clear air beneath ceiling dome (leave structural ceiling above)
            g.set_block(x, cy + 1, z, "smooth_stone")
            g.set_block(x, cy + 2, z, "smooth_stone")

            # Determine iconic dome ceiling block!
            angle = math.atan2(dz, dx)
            # 1) Colossal 13m Glowing Red 5-Pointed Star (radius 7.2m -> unmistakable crisp star!)
            if _point_in_star5(dx, dz, r_outer=7.2, r_inner=2.95):
                if r_circ <= 2.4:
                    blk = "red_stained_glass"
                    g.set_block(x, cy + 1, z, "ochre_froglight")  # Backlit ruby glow!
                else:
                    blk = "red_concrete" if (int(r_circ * 2) % 2 == 0) else "red_stained_glass"
                    g.set_block(x, cy + 1, z, "glowstone")
            # 2) Golden Sunflower Petal Ring (7.2m .. 10.4m)
            elif r_circ <= 10.4:
                petal = math.sin(angle * 20.0)
                if r_circ <= 8.6:
                    blk = "gold_block" if petal > -0.2 else "ochre_froglight"
                else:
                    blk = "yellow_concrete" if petal > 0.1 else "ochre_froglight"
            # 3) Radiating Golden Light Rays (70道光芒意象) between 10.4m and 14.2m
            elif r_circ <= 14.2:
                ray = math.cos(angle * 35.0)
                blk = "gold_block" if ray > 0.35 else ("ochre_froglight" if (r_circ < 11.8 and ray > 0.0) else "smooth_quartz")
            # 4) 3 Concentric Rippling Water-Wave Cove Lights (三层水波暗灯槽)
            elif is_cove_light:
                blk = "ochre_froglight" if (x + z) % 2 == 0 else "sea_lantern"
            else:
                # 5) Hundreds of "Starry Sky" Pin-Lights (满天星灯) in radial concentric grid!
                is_star_ring = any(abs(r_circ - rr) < 0.65 for rr in (17.5, 20.8, 28.0, 31.2, 38.0, 41.5, 45.5))
                n_lamps = max(12, int(round(r_circ * 1.45)))
                ang_step = (2.0 * math.pi) / n_lamps
                ang_mod = abs(((angle + math.pi) % ang_step) - ang_step * 0.5)
                if is_star_ring and ang_mod < (0.52 / max(6.0, r_circ)):
                    blk = "sea_lantern"
                else:
                    # Serene smooth ivory-celadon "水天一色" acoustic dome vault!
                    blk = "polished_diorite" if (int(r_circ) % 5 == 0) else "smooth_quartz"

            g.set_block(x, cy, z, blk)

    # =========================================================================
    # 3. WEST PRESIDIUM STAGE (主席台, X=-92..-66, Z=-22..+22)
    # =========================================================================
    # Stage floor rises cleanly to Y=7 (2m above stalls floor Y=5!)
    g.fill(-93, 5, -24, -65, 7, 24, "spruce_planks")
    g.fill(-66, 6, -24, -65, 7, 24, "dark_oak_planks")  # front mahogany stage apron
    g.fill(-64, 6, -22, -64, 6, 22, "smooth_sandstone_slab[type=bottom]")  # orchestra pit lip
    # Red velvet carpet across entire Presidium Stage!
    g.fill(-91, 8, -21, -67, 8, 21, "red_carpet")

    # Side stage access steps (Z=±22)
    for sign in (-1, 1):
        g.fill(-70, 6, sign * 23, -68, 6, sign * 25, "spruce_stairs[facing=north]" if sign == 1 else "spruce_stairs[facing=south]")
        g.fill(-70, 7, sign * 22, -68, 7, sign * 23, "spruce_planks")

    # Towering Crimson Velvet Backdrop Curtain Wall (X=-93, Z=-24..+24, Y=8..28)
    for y in range(8, 29):
        for z in range(-24, 25):
            # Subtle vertical velvet curtain folds!
            blk = "red_wool" if (z % 2 == 0) else "red_concrete"
            if abs(z) >= 22:
                blk = "dark_oak_planks" if y % 4 != 0 else "gold_block"
            g.set_block(-93, y, z, blk)
    # Golden curtain valance & stage proscenium arch overhead (X=-66, Y=26..30)
    g.fill(-93, 28, -24, -65, 29, 24, "smooth_sandstone")
    g.fill(-66, 26, -24, -66, 28, 24, "gold_block")
    g.fill(-66, 27, -23, -66, 27, 23, "red_concrete")
    for z in range(-22, 23, 4):
        g.set_block(-67, 26, z, "ochre_froglight")  # Stage spotlight bar!

    # 10 SYMMETRICAL VIBRANT RED FLAGS (10面鲜艳红旗, 5 Left + 5 Right flanking center!)
    flag_zs = [-16, -13, -10, -7, -4, 4, 7, 10, 13, 16]
    for fz in flag_zs:
        # Gilded flagpole & finial spear
        g.fill(-92, 8, fz, -92, 22, fz, "gold_block")
        g.set_block(-92, 23, fz, "ochre_froglight")
        # Draped crimson flag banner with golden tassel fringe!
        g.fill(-91, 10, fz - 1, -91, 21, fz + 1, "red_concrete")
        g.fill(-91, 11, fz, -91, 20, fz, "red_wool")
        g.set_block(-91, 10, fz - 1, "gold_block")
        g.set_block(-91, 10, fz + 1, "gold_block")
        # Pedestal base for each flag
        g.fill(-92, 8, fz - 1, -91, 8, fz + 1, "smooth_quartz")

    # COLOSSAL GLOWING NATIONAL EMBLEM (巨型中华人民共和国国徽) high above center Presidium!
    g.draw_national_emblem(cx=-92, cy=18, cz=0, facing="east", radius=4)

    # 5 Tiered Rows of Presidium Leader Tables & Armchairs (主席台五排坐席)
    for row_idx, rx in enumerate((-72, -76, -80, -84, -88)):
        ry = 8 + (row_idx // 2)  # gently stepped up toward back of stage!
        if ry > 8:
            g.fill(rx - 2, 8, -19, rx + 1, ry - 1, 19, "spruce_planks")
            g.fill(rx - 2, ry, -19, rx + 1, ry, 19, "red_carpet")
        # Long dark-mahogany Presidium desk with emerald/red runner
        for rz in range(-17, 18):
            if rz in (-6, 6):  # walking aisles through Presidium
                continue
            g.set_block(rx + 1, ry, rz, "dark_oak_planks")
            g.set_block(rx + 1, ry + 1, rz, "red_carpet")
            # Leader armchairs facing East (+X toward the 10,000 delegates!)
            if rz % 2 == 0:
                g.set_block(rx, ry, rz, "crimson_stairs[facing=west]")  # seat faces East!
            # Delicate table microphones & white porcelain teacups on front row
            if row_idx == 0 and rz % 4 == 0:
                g.set_block(rx + 1, ry + 1, rz, "flower_pot")
            elif row_idx == 0 and rz % 4 == 2:
                g.set_block(rx + 1, ry + 1, rz, "lever" if False else "end_rod[facing=up]")

    # Central Speaker's Rostrum (发言讲台) at X=-68, Z=0!
    g.fill(-69, 8, -2, -67, 8, 2, "dark_oak_planks")
    g.set_block(-67, 9, 0, "lectern[facing=east,has_book=true]")
    g.set_block(-67, 9, -1, "potted_red_tulip")
    g.set_block(-67, 9, 1, "potted_white_tulip")
    # Floral decoration border along front edge of stage
    for fz in range(-18, 19, 3):
        if abs(fz) > 3:
            g.set_block(-66, 8, fz, "potted_red_tulip" if fz % 6 == 0 else "potted_white_tulip")

    # =========================================================================
    # 4. 1ST FLOOR SLOPED FAN-SHAPED STALLS (一层池座, 3,693座意象, X=-62..+10)
    # =========================================================================
    # Smooth slope rising from Y=5 at X=-62 to Y=11 at X=+10!
    for x in range(-62, 11):
        hw = int(round(_fan_half_width(x))) - 2
        t = (x - (-62)) / 72.0
        sy = 5 + int(round(6.0 * t))
        is_row = (x % 2 == 0) and (x not in (-62, -61, -30, -29, 8, 9, 10))  # cross-aisles at X=-30 & X=+9!

        for z in range(-hw, hw + 1):
            # Solid sloped subfloor
            g.fill(x, 5, z, x, sy, z, "smooth_sandstone")
            # 6 radial aisles fanning from stage (Z angles ~ 0, ±14°, ±28°)
            dist_x = max(12.0, x - (-88.0))
            ang_deg = math.degrees(math.atan2(z, dist_x))
            is_aisle = (
                abs(z) <= 1
                or abs(abs(ang_deg) - 12.5) < 1.35
                or abs(abs(ang_deg) - 24.5) < 1.35
                or abs(z) >= hw - 1
            )
            if is_aisle or not is_row:
                g.set_block(x, sy + 1, z, "red_carpet")
            else:
                # Burgundy/crimson auditorium seats facing West toward Presidium Stage!
                # (In MC stairs, facing=east has backrest on east so player sits facing WEST!)
                g.set_block(x, sy + 1, z, "crimson_stairs[facing=east]")

    # 6 Grand East Entrances connecting Central Hall (X=+16) into 1F Auditorium Stalls (X=+10..+16)
    # Note: 1F back landing at X=+10..+15 is Y=11, descending cleanly via grand entry stairs to Central Hall Y=5!
    # Wait: in reality, Central Hall 1F enters the 1F stalls near the middle/back, and stalls slope slightly down.
    # Let's make the East cross-lobby (X=+11..+15) at Y=11 with broad carpeted stairs descending on X=+12..+17 or keep back stalls at Y=8 so only 3 steps from Y=5!
    # EVEN BETTER: let's build smooth carpeted grand access stairs inside the 6 portals at X=+11..+16!
    for pz in (-28, -18, -8, 8, 18, 28):
        # Clear grand portal opening through X=14..17 (6 doors!)
        g.fill(11, 6, pz - 2, 17, 14, pz + 2, "air")
        # Smooth walkable steps from Central Hall (Y=5 at X=17) up to Back Stalls Aisle (Y=11 at X=11)
        for s_i, sx in enumerate((16, 15, 14, 13, 12, 11)):
            step_y = 6 + s_i
            g.fill(sx, 5, pz - 2, sx, step_y - 1, pz + 2, "smooth_quartz")
            g.fill(sx, step_y, pz - 2, sx, step_y, pz + 2, "smooth_quartz_stairs[facing=west]")
            g.fill(sx, step_y, pz - 1, sx, step_y, pz + 1, "red_terracotta")
        # Portal gilded framing
        g.fill(15, 14, pz - 3, 16, 14, pz + 3, "gold_block")

    # =========================================================================
    # 5. 2ND FLOOR CANTILEVERED BALCONY (二层挑台楼座, 3,515座意象, Y=15..21)
    # =========================================================================
    for x in range(-32, 13):
        hw = int(round(_fan_half_width(x))) - 2
        # Sweeping concave front curve (cantilevered deepest along sides, curving gracefully around East!)
        for z in range(-hw, hw + 1):
            curve_front_x = -12.0 - 0.0155 * (z * z)
            if x < curve_front_x:
                continue
            depth_back = x - curve_front_x
            by = 15 + int(min(6, depth_back // 4.2))
            # Cantilevered soffit & acoustic underside ceiling
            g.set_block(x, by - 1, z, "smooth_quartz")
            g.set_block(x, by, z, "smooth_sandstone")
            # Curved cream-and-gold balcony front parapet!
            if depth_back < 1.35:
                g.set_block(x, by + 1, z, "smooth_quartz")
                g.set_block(x, by + 2, z, "gold_block" if (z % 2 == 0) else "smooth_quartz_slab[type=bottom]")
                # Recessed warm balcony-front indirect lighting
                g.set_block(x, by - 1, z, "ochre_froglight" if (z % 3 == 0) else "smooth_quartz")
                continue

            dist_x = max(12.0, x - (-88.0))
            ang_deg = math.degrees(math.atan2(z, dist_x))
            is_aisle = (
                abs(z) <= 1
                or abs(abs(ang_deg) - 13.0) < 1.4
                or abs(abs(ang_deg) - 25.0) < 1.4
                or abs(z) >= hw - 1
                or x >= 10
            )
            if is_aisle or (x % 2 == 1):
                g.set_block(x, by + 1, z, "red_carpet")
            else:
                g.set_block(x, by + 1, z, "crimson_stairs[facing=east]")

    # 4 Grand 2F Doors from Central Hall 2F Mezzanine (X=+16, Y=15) into 2F Balcony (Y=20..21)
    for pz in (-26, -12, 12, 26):
        g.fill(11, 16, pz - 2, 17, 23, pz + 2, "air")
        for s_i, sx in enumerate((16, 15, 14, 13, 12)):
            step_y = 16 + s_i
            g.fill(sx, 15, pz - 2, sx, step_y - 1, pz + 2, "smooth_quartz")
            g.fill(sx, step_y, pz - 2, sx, step_y, pz + 2, "smooth_quartz_stairs[facing=west]")

    # =========================================================================
    # 6. 3RD FLOOR CANTILEVERED UPPER BALCONY (三层高座, 2,518座意象, Y=23..28)
    # =========================================================================
    for x in range(-18, 13):
        hw = int(round(_fan_half_width(x))) - 2
        for z in range(-hw, hw + 1):
            curve_front_x = -2.0 - 0.0125 * (z * z)
            if x < curve_front_x:
                continue
            depth_back = x - curve_front_x
            by = 23 + int(min(5, depth_back // 3.4))
            g.set_block(x, by - 1, z, "smooth_quartz")
            g.set_block(x, by, z, "smooth_sandstone")
            if depth_back < 1.35:
                g.set_block(x, by + 1, z, "smooth_quartz")
                g.set_block(x, by + 2, z, "gold_block" if (z % 2 == 0) else "smooth_quartz_slab[type=bottom]")
                g.set_block(x, by - 1, z, "ochre_froglight" if (z % 3 == 0) else "smooth_quartz")
                continue

            dist_x = max(12.0, x - (-88.0))
            ang_deg = math.degrees(math.atan2(z, dist_x))
            is_aisle = (
                abs(z) <= 1
                or abs(abs(ang_deg) - 14.0) < 1.5
                or abs(z) >= hw - 1
                or x >= 10
            )
            if is_aisle or (x % 2 == 1):
                g.set_block(x, by + 1, z, "red_carpet")
            else:
                g.set_block(x, by + 1, z, "crimson_stairs[facing=east]")

    # 4 Grand 3F Doors from Golden Hall Foyer (X=+16, Y=23) into 3F Balcony (Y=28)
    for pz in (-24, -10, 10, 24):
        g.fill(11, 24, pz - 2, 17, 30, pz + 2, "air")
        for s_i, sx in enumerate((16, 15, 14, 13, 12)):
            step_y = 24 + s_i
            g.fill(sx, 23, pz - 2, sx, step_y - 1, pz + 2, "smooth_quartz")
            g.fill(sx, step_y, pz - 2, sx, step_y, pz + 2, "smooth_quartz_stairs[facing=west]")

    # Broadcast & Simultaneous Interpretation Glass Control Booths at East Rear of 3F (X=13..15, Z=-6..+6, Y=27..30)
    g.fill(13, 27, -6, 15, 30, 6, "dark_oak_planks")
    g.fill(14, 28, -5, 14, 29, 5, "air")
    g.fill(13, 28, -5, 13, 29, 5, "glass")
    g.set_block(14, 29, 0, "sea_lantern")

    # Crisp golden plaques inside Auditorium entrance lobby
    g.add_text_display(16.6, 13.8, 0.5, -90.0, "万人大礼堂", color="#FFD700", scale_x=3.2, scale_y=3.2, background=0xE0600808)
    g.add_text_display(16.6, 21.8, 0.5, -90.0, "万人大礼堂 · 二层楼座", color="#FFD700", scale_x=2.4, scale_y=2.4, background=0xE0600808)
    g.add_text_display(16.6, 29.8, 0.5, -90.0, "万人大礼堂 · 三层高座", color="#FFD700", scale_x=2.4, scale_y=2.4, background=0xE0600808)
