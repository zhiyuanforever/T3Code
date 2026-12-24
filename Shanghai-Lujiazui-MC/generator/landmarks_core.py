"""
Flagship Lujiazui Mega-Landmarks (True 1:2 Architectural Scale, Y=-39..+278):
1. 上海中心大厦 (Shanghai Tower, 632m -> 316 blocks, 120° helical twist + V-notch + 9 sky-gardens)
2. 上海环球金融中心 (SWFC, 492m -> 246 blocks, tapered chamfered prism + trapezoidal sky-aperture + 100F glass skywalk)
3. 东方明珠广播电视塔 (Oriental Pearl Tower, 468m -> 234 blocks, 3 tripod legs + 3 core tubes + lower/upper/space spheres + 5 small spheres)
4. 金茂大厦 (Jin Mao Tower, 420.5m -> 210 blocks, 13-tier stepped Neo-Chinese pagoda + hollow Grand Hyatt sky-atrium + glowing spire)
"""

from __future__ import annotations

import math

import numpy as np

from terrain_urban import SIDEWALK_Y
from world_grid import WorldGrid


def build_shanghai_tower(g: WorldGrid, cx: int = 122, cz: int = 196) -> None:
    """
    Build Shanghai Tower (上海中心大厦, 632m -> 316 blocks tall, Y=-39..+277).
    Vectorized slice-by-slice generation for ultra-crisp 120-degree helical
    rounded-triangle double-skin curtain wall, spiraling V-notch wind channel,
    9 stacked indoor sky-garden atriums, 118F observation deck, and sweeping
    asymmetric sloped illuminated crown!
    """
    print("  [Landmark 1/4] Building Shanghai Tower (上海中心大厦, H=316 blocks)...")
    y0 = SIDEWALK_Y
    height = 316  # top at Y = +277

    # Pre-register block palette
    b_glass_outer = g.b("light_blue_stained_glass")
    b_glass_cyan = g.b("cyan_stained_glass")
    b_glass_white = g.b("white_stained_glass")
    b_glass_dark = g.b("gray_stained_glass")
    b_glass_clear = g.b("glass")
    b_spandrel = g.b("white_concrete")
    b_silver = g.b("light_gray_concrete")
    b_quartz = g.b("smooth_quartz")
    b_steel = g.b("polished_deepslate")
    b_sea = g.b("sea_lantern")
    b_ochre = g.b("ochre_froglight")
    b_leaf = g.b("oak_leaves")
    b_flower_leaf = g.b("flowering_azalea_leaves")
    b_grass = g.b("grass_block")
    b_air = g.b("air")
    b_end_rod = g.b("end_rod[facing=up]")

    # 1. Grand Elliptical Podium & Entrance Plaza (Y = -39..-19), fits cleanly inside road block!
    g.draw_cylinder(cx, cz, y0, y0, 29.0, "smooth_quartz")
    g.draw_cylinder(cx, cz, y0, y0, 27.5, "polished_andesite", r_inner=26.2)
    # Curved 2-wing luxury glass podium base (height 18)
    for dy in range(1, 19):
        y = y0 + dy
        rad_p = 26.8 - (dy * 0.10)
        if dy == 18:
            g.draw_cylinder(cx, cz, y, y, rad_p, b_quartz)
            g.draw_cylinder(cx, cz, y, y, rad_p - 1.5, b_grass)
        elif dy % 4 == 0:
            g.draw_cylinder(cx, cz, y, y, rad_p, b_spandrel, r_inner=rad_p - 1.6)
        else:
            g.draw_cylinder(cx, cz, y, y, rad_p, b_glass_outer, r_inner=rad_p - 1.3)
    # Grand open lobby entrance on north side (facing Three-Piece Suite photo plaza)
    g.fill(cx - 5, y0 + 1, cz - 28, cx + 5, y0 + 8, cz - 18, b_air)
    g.fill(cx - 6, y0 + 9, cz - 28, cx + 6, y0 + 9, cz - 22, b_spandrel)
    g.fill(cx - 4, y0 + 8, cz - 27, cx + 4, y0 + 8, cz - 24, b_sea)

    # 2. Vectorized Main Helical Twisting Tower (Y = y0+1 to y0+height)
    max_r = 28
    xs = np.arange(cx - max_r, cx + max_r + 1, dtype=np.float32)[None, :] - cx
    zs = np.arange(cz - max_r, cz + max_r + 1, dtype=np.float32)[:, None] - cz
    r_grid = np.sqrt(xs * xs + zs * zs)
    ang_grid = np.arctan2(zs, xs)  # [-pi, pi]

    x_slice = slice(cx - max_r - g.min_x, cx + max_r + 1 - g.min_x)
    z_slice = slice(cz - max_r - g.min_z, cz + max_r + 1 - g.min_z)

    # 9 stacked sky-garden zones (~31 blocks each)
    zone_h = 31

    for dy in range(1, height + 1):
        y = y0 + dy
        t = dy / float(height)  # 0.0 -> 1.0

        # Smooth aerodynamic taper: base mean radius 24.0 -> crown mean radius 13.8
        base_r = 24.0 * (1.0 - 0.425 * (t ** 1.05))
        # Iconic 120-degree helical rotation (2*pi/3 radians)
        twist = -0.35 + t * (2.0 * math.pi / 3.0)
        rel_ang = ang_grid - twist

        # Rounded equilateral triangle contour (3-lobed soft Reuleaux triangle)
        # r_tri(a) = base_r * (1 + 0.135 * cos(3*a) + 0.022 * cos(6*a))
        r_outer = base_r * (1.0 + 0.135 * np.cos(3.0 * rel_ang) + 0.022 * np.cos(6.0 * rel_ang))

        # Signature spiraling V-notch wind/rain groove around rel_ang == pi (or -pi)
        # Angular distance from notch angle (pi)
        d_notch = np.abs(((rel_ang - math.pi + math.pi) % (2.0 * math.pi)) - math.pi)
        notch_cut = np.clip(1.0 - d_notch / 0.24, 0.0, 1.0) * (base_r * 0.22)
        r_outer = r_outer - notch_cut

        # Sweeping asymmetric sloped crown cut at top 12% of tower (t > 0.875)
        if t > 0.875:
            # Crown rises highest opposite the V-notch (rel_ang ≈ 0) and dips smoothly toward V-notch (rel_ang ≈ pi)
            crown_t = (t - 0.875) / 0.125  # 0 -> 1
            # Allowable height fraction along angle
            max_crown_t = 0.52 + 0.48 * np.cos(rel_ang)
            alive_angle = crown_t <= max_crown_t
            is_crown_rim = alive_angle & (crown_t >= max_crown_t - 0.085)
        else:
            alive_angle = None
            is_crown_rim = None

        # Outer curtain wall shell (thickness ~1.35 blocks)
        in_outer_solid = r_grid <= r_outer
        outer_shell = in_outer_solid & (r_grid >= r_outer - 1.35)
        if alive_angle is not None:
            in_outer_solid &= alive_angle
            outer_shell &= alive_angle
            # CRITICAL: Constrain crown rim strictly to the outer curtain wall shell (no winged overhang!)
            is_crown_rim = outer_shell & (crown_t >= max_crown_t - 0.085)

        # Inner circular office tower core (stops below crown at t = 0.90)
        r_core = base_r * 0.62
        has_core = t <= 0.905
        in_core = (r_grid <= r_core) if has_core else np.zeros_like(in_outer_solid)
        core_shell = in_core & (r_grid >= r_core - 1.25)

        # Zone floor slabs & sky-gardens (every 31 blocks!)
        zone_pos = dy % zone_h
        is_zone_floor = (zone_pos == 0) and (t < 0.89)
        is_sky_garden = (zone_pos in (1, 2, 3)) and (t < 0.88) and (dy > 20)
        is_obs_deck = (277 <= dy <= 284)  # 118F Shanghai Top Observation Deck (Y = 238..245)

        layer = g.blocks[y - g.min_y, z_slice, x_slice]

        # Clear interior cavity inside outer shell (above podium)
        if dy > 18:
            layer[in_outer_solid] = b_air

        # Sky-garden atrium floors & indoor greenery visible through outer double-skin glass!
        if is_zone_floor:
            atrium_ring = in_outer_solid & (~in_core)
            layer[atrium_ring] = b_quartz
            # Subtle atrium ring uplighting
            glow_ring = atrium_ring & (np.abs(r_grid - (r_core + 1.8)) < 0.8)
            layer[glow_ring] = b_sea
        elif is_sky_garden:
            # Green garden planters & indoor atrium trees between core and glass skin
            atrium_mid = (r_grid > r_core + 1.5) & (r_grid < r_outer - 2.2) & in_outer_solid
            if zone_pos == 1:
                garden_patch = atrium_mid & (np.sin(rel_ang * 6.0) > 0.15)
                layer[garden_patch] = b_grass
            elif zone_pos in (2, 3):
                foliage = atrium_mid & (np.sin(rel_ang * 6.0) > 0.28)
                foliage_blk = np.where((xs + zs + dy).astype(np.int32) % 5 == 0, b_flower_leaf, b_leaf)
                layer[foliage] = foliage_blk[foliage]

        # 118F Observation Deck ("上海之巅观光厅")
        if dy == 277:
            layer[in_outer_solid] = b_quartz
            ring_light = in_outer_solid & (np.abs(r_grid - (base_r * 0.78)) < 0.9)
            layer[ring_light] = b_sea
        elif dy == 284:
            layer[in_outer_solid] = b_spandrel

        # Inner office core with realistic lit/unlit floor plates & elevator shaft
        if has_core and not is_obs_deck:
            if dy % 4 == 0:
                layer[in_core] = b_silver
                # Central elevator shaft opening
                layer[r_grid <= 4.0] = b_steel
            else:
                # Warm illuminated modern office windows on inner core facade
                win_pat = ((np.floor((rel_ang + math.pi) * 10.0).astype(np.int32) + dy // 4) % 3) != 0
                layer[core_shell] = np.where(win_pat[core_shell], b_ochre, b_glass_dark)
                # Keep interior elevator hub structured
                elev = (r_grid <= 4.2) & (r_grid >= 3.0)
                layer[elev] = b_steel

        # Outer Helical Glass Curtain Wall + Silver Horizontal Spandrel Rings + Glowing V-Notch Ribs
        is_spandrel = (dy % 4 == 0) or is_zone_floor
        is_notch_edge = outer_shell & (d_notch < 0.27) & (d_notch > 0.16)
        # Vertical mullion ribs spaced around the rounded triangle
        mullion = (np.abs(np.sin(rel_ang * 18.0)) > 0.96)

        if is_obs_deck and 278 <= dy <= 283:
            # Ultra-clear panoramic observation deck windows
            layer[outer_shell] = b_glass_clear
        elif is_spandrel:
            layer[outer_shell] = b_spandrel if (dy % 12 == 0 or is_zone_floor) else b_silver
            # Illuminated glowing white/cyan ring at every zone boundary (9 iconic horizontal light bands!)
            if is_zone_floor:
                layer[outer_shell] = b_sea
        else:
            # Crystalline alternating cyan & ice-blue glass facade
            pane = np.where(
                mullion,
                b_glass_white,
                np.where(((np.floor(rel_ang * 12.0).astype(np.int32) + dy) % 4) == 0, b_glass_cyan, b_glass_outer),
            )
            layer[outer_shell] = pane[outer_shell]

        # Spiraling bright white/cyan LED strips framing the V-notch groove!
        if np.any(is_notch_edge):
            layer[is_notch_edge] = b_sea if (dy % 2 == 0) else b_spandrel

        # Sweeping Illuminated Crown Rim & Rooftop Wind-Turbine Louvers
        if is_crown_rim is not None and np.any(is_crown_rim):
            layer[is_crown_rim] = b_sea
            # Crown rooftop parapet trim
            crown_inner = in_outer_solid & (r_grid >= r_outer - 2.4) & (~outer_shell)
            layer[crown_inner] = b_spandrel

    # Rooftop subtle spire/antenna accent & crown light beacon at highest apex
    apex_ang = -0.35 + (2.0 * math.pi / 3.0)
    ax = int(round(cx + math.cos(apex_ang) * 14.0))
    az = int(round(cz + math.sin(apex_ang) * 14.0))
    g.fill(ax, y0 + height + 1, az, ax, y0 + height + 4, az, b_end_rod)


def build_swfc(g: WorldGrid, cx: int = 205, cz: int = 125) -> None:
    """
    Build Shanghai World Financial Center (上海环球金融中心 / "开瓶器", 492m -> 246 blocks, Y=-39..+207).
    Authentic geometry:
    - 40x40 square base smoothly morphing via sweeping opposing curved slopes into a sharp linear crest
    - World-famous trapezoidal through-aperture (Y = 150..182) facing West-East toward the Bund!
    - Walkable 100F transparent glass Skywalk Observation Bridge (Y = 183..191) across the top beam!
    - Glowing blue-white LED architectural trim outlining the tapered slopes & trapezoid aperture!
    """
    print("  [Landmark 2/4] Building SWFC (上海环球金融中心, H=246 blocks)...")
    y0 = SIDEWALK_Y
    height = 246  # top at Y = +207

    b_glass_blue = g.b("light_blue_stained_glass")
    b_glass_cyan = g.b("cyan_stained_glass")
    b_glass_gray = g.b("gray_stained_glass")
    b_glass_clear = g.b("glass")
    b_silver = g.b("light_gray_concrete")
    b_steel = g.b("gray_concrete")
    b_iron = g.b("iron_block")
    b_quartz = g.b("smooth_quartz")
    b_white = g.b("white_concrete")
    b_sea = g.b("sea_lantern")
    b_ochre = g.b("ochre_froglight")
    b_air = g.b("air")
    b_pane = g.b("cyan_stained_glass_pane")

    # Podium base plaza
    g.fill(cx - 25, y0, cz - 25, cx + 25, y0, cz + 25, "polished_andesite")
    g.fill(cx - 23, y0, cz - 23, cx + 23, y0, cz + 23, b_quartz)

    # Low-rise granite & glass wing podium (height 12)
    for dy in range(1, 13):
        y = y0 + dy
        blk = b_quartz if dy in (1, 12) or dy % 4 == 0 else b_glass_blue
        g.fill_hollow_box(cx - 23, y, cz - 23, cx + 23, y, cz + 23, blk)
    g.fill(cx - 23, y0 + 13, cz - 23, cx + 23, y0 + 13, cz + 23, b_silver)

    # Coordinate grid around SWFC center
    half_max = 21
    xs = np.arange(cx - half_max, cx + half_max + 1, dtype=np.float32)[None, :] - cx
    zs = np.arange(cz - half_max, cz + half_max + 1, dtype=np.float32)[:, None] - cz
    ax = np.abs(xs)
    az = np.abs(zs)

    x_slice = slice(cx - half_max - g.min_x, cx + half_max + 1 - g.min_x)
    z_slice = slice(cz - half_max - g.min_z, cz + half_max + 1 - g.min_z)

    # Trapezoidal aperture spans dy = 190..220 (Y = 151..181)
    # 100F Skywalk bridge spans dy = 221..232 (Y = 182..193)
    ap_y0, ap_y1 = 190, 220

    for dy in range(1, height + 1):
        y = y0 + dy
        t = dy / float(height)  # 0.0 -> 1.0

        # Sweeping KPF diagonal chamfer geometry:
        # Base is 40x40 square (hx=20, hz=20).
        # X-half-width tapers smoothly from 20.0 down to 4.2 at the razor-sharp top crest.
        # Z-half-width tapers gently from 20.0 down to 16.5.
        hx = 20.0 * (1.0 - 0.79 * (t ** 1.18))
        hz = 20.0 * (1.0 - 0.175 * (t ** 1.1))

        # Subtle diagonal corner bevels on lower half mimicking SWFC's giant sweeping arc cuts
        cut_limit = (hx + hz) * (0.94 - 0.06 * math.sin(t * math.pi))
        in_body = (ax <= hx) & (az <= hz) & ((ax + az) <= cut_limit)

        # Carve the iconic trapezoidal sky-aperture through the entire X thickness!
        in_aperture = np.zeros_like(in_body)
        is_aperture_rim = np.zeros_like(in_body)
        if ap_y0 <= dy <= ap_y1:
            ap_t = (dy - ap_y0) / float(ap_y1 - ap_y0)  # 0 at bottom -> 1 at top
            # Inverted trapezoid: bottom half-width 5.2 -> top half-width 9.8
            ap_hz = 5.2 + 4.6 * ap_t
            in_aperture = in_body & (az <= ap_hz)
            is_aperture_rim = in_body & (az > ap_hz) & (az <= ap_hz + 1.35)
            in_body = in_body & (~in_aperture)

        # Compute outer perimeter wall mask (1-block shell)
        # Shift-based erosion to detect exact boundary voxels of `in_body`
        interior = np.zeros_like(in_body)
        interior[1:-1, 1:-1] = (
            in_body[1:-1, 1:-1]
            & in_body[:-2, 1:-1]
            & in_body[2:, 1:-1]
            & in_body[1:-1, :-2]
            & in_body[1:-1, 2:]
        )
        shell = in_body & (~interior)

        layer = g.blocks[y - g.min_y, z_slice, x_slice]
        layer[in_body] = b_air
        if np.any(in_aperture):
            layer[in_aperture] = b_air

        # Horizontal structural floor slabs & refuge mechanical louver bands (every 30 blocks)
        is_refuge = (dy % 30 in (0, 1)) and (dy < ap_y0 - 4)
        is_floor = (dy % 4 == 0) and (dy < ap_y0)
        is_94f_obs = (ap_y0 - 8 <= dy <= ap_y0 - 1)
        is_100f_skywalk = (ap_y1 + 1 <= dy <= ap_y1 + 9)

        if is_floor and not is_94f_obs:
            layer[interior] = b_steel
            # Warm office ceiling illumination glowing subtly through windows
            lit_ring = interior & ((ax >= hx - 3.5) | (az >= hz - 3.5))
            lit_mask = lit_ring & (((xs.astype(np.int32) + zs.astype(np.int32) + dy) % 5) < 3)
            layer[lit_mask] = b_ochre

        # 94F / 97F Observation Hall right below the aperture
        if dy == ap_y0 - 8:
            layer[in_body] = b_quartz
        elif dy == ap_y0 - 1:
            # Illuminated floor ledge directly beneath the trapezoidal aperture!
            layer[in_body] = b_white
            ap_ledge = in_body & (az <= 6.2)
            layer[ap_ledge] = b_sea

        # 100F World-Famous Glass-Floor Skywalk Bridge right above the aperture (dy = 221..229)!
        if is_100f_skywalk:
            if dy == ap_y1 + 1:
                # Underside glowing cyan-white bridge soffit & glass center strip!
                layer[in_body] = b_white
                glass_walk = in_body & (az <= 9.5) & (ax <= 1.8)
                layer[glass_walk] = b_glass_clear
                edge_glow = in_body & (az <= 10.2) & (ax >= hx - 1.2)
                layer[edge_glow] = b_sea
            elif dy == ap_y1 + 2:
                # Transparent glass observation floor & quartz side walkways + railings
                layer[interior] = b_quartz
                glass_walk = interior & (az <= 9.0) & (ax <= 1.6)
                layer[glass_walk] = b_glass_clear
            elif dy == ap_y1 + 9:
                layer[in_body] = b_white
                strip = interior & (ax <= 1.2)
                layer[strip] = b_sea
            else:
                layer[interior] = b_air

        # Top blade crest above 100F (dy = 230..246): dramatic narrowing silver crest + glowing blue-white apex!
        if dy > ap_y1 + 9:
            if dy >= height - 2:
                layer[in_body] = b_sea if dy == height else b_white
            elif dy % 4 == 0:
                layer[in_body] = b_iron

        # Facade Shell Cladding: iconic metallic silver-blue curtain wall + diagonal structural lines
        if is_100f_skywalk and (ap_y1 + 2 <= dy <= ap_y1 + 8):
            # Crystal-clear panoramic windows on the 100F skywalk!
            sky_mullion = np.broadcast_to((np.abs(zs) % 4 == 0), shell.shape)
            layer[shell] = np.where(sky_mullion[shell], b_iron, b_glass_clear)
        elif is_refuge:
            layer[shell] = b_steel
        else:
            # Fine vertical mullions + crisp horizontal spandrels every 4 blocks
            is_h_bar = (dy % 4 == 0)
            is_v_bar = ((xs.astype(np.int32) % 3 == 0) & (az >= hz - 1.2)) | ((zs.astype(np.int32) % 3 == 0) & (ax >= hx - 1.2))
            # Iconic SWFC giant diagonal X-brace shadow bands on the sweeping sloped West/East faces
            diag_brace = (np.abs(((zs + dy * 0.55) % 28.0) - 14.0) < 0.75) | (np.abs(((zs - dy * 0.55) % 28.0) - 14.0) < 0.75)

            if is_h_bar:
                layer[shell] = b_silver
            else:
                # Subtle scattered glowing architectural office lights on SWFC's facade
                office_lit = (((xs.astype(np.int32) * 5 + zs.astype(np.int32) * 7 + (dy // 4) * 13) % 19) == 0)
                glass_var = np.where(
                    is_v_bar,
                    b_iron,
                    np.where(office_lit, b_ochre, np.where(diag_brace, b_glass_cyan, b_glass_blue)),
                )
                layer[shell] = glass_var[shell]

        # Crisp glowing cyan-white LED edge rails running up the 4 main chamfer edges!
        is_corner_edge = shell & (ax >= hx - 1.3) & (az >= hz - 1.3)
        if np.any(is_corner_edge):
            layer[is_corner_edge] = b_sea if (dy % 2 == 0) else b_white

        # Glowing outline framing the iconic trapezoidal sky-aperture!
        if np.any(is_aperture_rim):
            layer[is_aperture_rim] = b_sea if (dy % 2 == 0) else b_white

    # Grand ground-level West & North Entrance Portals
    g.fill(cx - 23, y0 + 1, cz - 5, cx - 18, y0 + 7, cz + 5, b_air)
    g.fill(cx - 24, y0 + 8, cz - 6, cx - 20, y0 + 8, cz + 6, b_white)
    g.fill(cx - 23, y0 + 7, cz - 4, cx - 22, y0 + 7, cz + 4, b_sea)


def build_oriental_pearl_tower(g: WorldGrid, cx: int = -68, cz: int = -88) -> None:
    """
    Build Oriental Pearl Radio & TV Tower (东方明珠广播电视塔, 468m -> 234 blocks, Y=-39..+195).
    Signature details:
    - Grand circular granite plaza & 2-tier elevated marble pedestal
    - 3 massive inclined tripod support legs (60° angle) + 3 decorative base leg spheres
    - 3 vertical cylindrical concrete/glass elevator core columns arranged in equilateral triangle
    - Lower Main Sphere (下球体, R=17.5 at Y=+20) with hollow decks & magenta-pink LED rings
    - 5 Small Spheres (五个小球) suspended on horizontal steel struts around the mid-shaft
    - Upper Main Sphere (上球体, R=13.5 at Y=+92) with cantilevered 259m glass sightseeing ring & warm revolving restaurant
    - Space Capsule (太空舱, R=6.5 at Y=+134)
    - Red-and-white striped broadcast spire reaching Y=+195 with glowing aviation beacon!
    """
    print("  [Landmark 3/4] Building Oriental Pearl Tower (东方明珠广播电视塔, H=234 blocks)...")
    y0 = SIDEWALK_Y

    b_white = g.b("white_concrete")
    b_quartz = g.b("smooth_quartz")
    b_silver = g.b("light_gray_concrete")
    b_magenta = g.b("magenta_concrete")
    b_pink_g = g.b("pink_stained_glass")
    b_mag_g = g.b("magenta_stained_glass")
    b_purp_g = g.b("purple_stained_glass")
    b_clear_g = g.b("glass")
    b_blue_g = g.b("light_blue_stained_glass")
    b_warm_g = g.b("yellow_stained_glass")
    b_pearl = g.b("pearlescent_froglight")
    b_ochre = g.b("ochre_froglight")
    b_sea = g.b("sea_lantern")
    b_red = g.b("red_concrete")
    b_iron = g.b("iron_block")
    b_bars = g.b("iron_bars")
    b_air = g.b("air")

    # 1. Grand Circular Pearl Plaza (radius 34) & Reflective Fountain Rings
    g.draw_cylinder(cx, cz, y0, y0, 34.0, "polished_andesite")
    g.draw_cylinder(cx, cz, y0, y0, 31.0, b_quartz)
    g.draw_cylinder(cx, cz, y0, y0, 29.0, "pink_concrete", r_inner=27.8)
    g.draw_cylinder(cx, cz, y0, y0, 24.0, "water", r_inner=21.2)
    g.draw_cylinder(cx, cz, y0 - 1, y0 - 1, 24.0, b_sea, r_inner=21.2)

    # 2. Elevated 2-Tier Circular Marble Pedestal (Shanghai History Museum Base, Y = -39..-25)
    g.draw_cylinder(cx, cz, y0 + 1, y0 + 8, 19.5, b_quartz)
    g.draw_cylinder(cx, cz, y0 + 2, y0 + 7, 17.0, b_air)
    # Pedestal glass curtain wall gallery & glowing colonnade
    for deg in range(0, 360, 12):
        rad = math.radians(deg)
        px = int(round(cx + math.cos(rad) * 19.0))
        pz = int(round(cz + math.sin(rad) * 19.0))
        g.fill(px, y0 + 1, pz, px, y0 + 8, pz, "quartz_pillar")
        px2 = int(round(cx + math.cos(rad + 0.1) * 18.0))
        pz2 = int(round(cz + math.sin(rad + 0.1) * 18.0))
        g.fill(px2, y0 + 2, pz2, px2, y0 + 7, pz2, b_blue_g)
    g.draw_cylinder(cx, cz, y0 + 9, y0 + 13, 15.0, b_white)
    g.draw_cylinder(cx, cz, y0 + 14, y0 + 14, 15.5, b_pearl, r_inner=14.3)
    # Grand sweeping entrance steps on SE facing Mingzhu Ring Overpass
    for step in range(8):
        ang_s = math.radians(45)
        sx = cx + math.cos(ang_s) * (20 + step * 1.1)
        sz = cz + math.sin(ang_s) * (20 + step * 1.1)
        g.draw_line_2d(
            sx - math.sin(ang_s) * 5.0, sz + math.cos(ang_s) * 5.0,
            sx + math.sin(ang_s) * 5.0, sz - math.cos(ang_s) * 5.0,
            y0 + 8 - step, 2.2, b_quartz,
        )

    # 3. THREE Massive Inclined Tripod Support Legs (Y = -38 to Y = +16) + 3 Base Spheres!
    lower_sphere_y = 20
    upper_sphere_y = 92
    capsule_y = 134

    for k in range(3):
        ang = math.radians(k * 120 + 30)
        bx = cx + math.cos(ang) * 28.5
        bz = cz + math.sin(ang) * 28.5
        # Massive concrete anchor footing
        g.draw_cylinder(bx, bz, y0, y0 + 5, 5.2, b_quartz)
        g.draw_cylinder(bx, bz, y0 + 6, y0 + 6, 5.5, b_pearl, r_inner=4.4)
        # Inclined cylindrical tripod leg rising from anchor (bx, y0+4, bz) up to Lower Sphere rim
        tx = cx + math.cos(ang) * 7.5
        tz = cz + math.sin(ang) * 7.5
        g.draw_tube((bx, y0 + 3, bz), (tx, lower_sphere_y - 4, tz), 3.6, 2.9, b_white)
        # Glowing magenta-pink uplight strip along outer ridge of each inclined leg
        g.draw_tube(
            (bx + math.cos(ang) * 3.2, y0 + 6, bz + math.sin(ang) * 3.2),
            (tx + math.cos(ang) * 2.7, lower_sphere_y - 5, tz + math.sin(ang) * 2.7),
            0.85, 0.75, b_pearl,
        )
        # Iconic Small Base Sphere perched on lower leg (3 lower auxiliary spheres)
        sx_b = cx + math.cos(ang) * 21.5
        sz_b = cz + math.sin(ang) * 21.5
        g.draw_sphere(sx_b, y0 + 18, sz_b, 4.6, b_mag_g, hollow=False)
        g.draw_sphere(sx_b, y0 + 18, sz_b, 3.3, b_pearl, hollow=False)

    # 4. THREE Vertical Cylindrical Core Elevator Columns (Y = -28 to Y = +92)
    col_coords = []
    for k in range(3):
        ang = math.radians(k * 120 + 90)  # rotated 60° from outer legs!
        kx = cx + math.cos(ang) * 6.4
        kz = cz + math.sin(ang) * 6.4
        col_coords.append((kx, kz))
        g.draw_cylinder(kx, kz, y0 + 10, upper_sphere_y - 2, 3.1, b_white, r_inner=1.7)
        # Outer glass sightseeing elevator strip facing outward on each column!
        ex = int(round(kx + math.cos(ang) * 3.0))
        ez = int(round(kz + math.sin(ang) * 3.0))
        for y in range(y0 + 14, upper_sphere_y - 4):
            g.set_block(ex, y, ez, b_pearl if y % 6 == 0 else b_blue_g)

    # Horizontal triangular tie-beams & glowing pink structural rings linking the 3 vertical columns
    for y_tie in range(-12, upper_sphere_y - 8, 12):
        if lower_sphere_y - 16 <= y_tie <= lower_sphere_y + 16:
            continue
        for k in range(3):
            p0 = col_coords[k]
            p1 = col_coords[(k + 1) % 3]
            g.draw_line_2d(p0[0], p0[1], p1[0], p1[1], y_tie, 2.2, b_white, y_top=y_tie + 1)
            g.draw_line_2d(p0[0], p0[1], p1[0], p1[1], y_tie, 1.0, b_pearl)

    # 5. FIVE Suspended Mid-Shaft Small Spheres ("五个小球") orbiting between Lower & Upper Spheres!
    for idx in range(5):
        ang = math.radians(idx * 72 + 18)
        sy_small = 44 + idx * 8
        sx_s = cx + math.cos(ang) * 12.2
        sz_s = cz + math.sin(ang) * 12.2
        # Horizontal radial steel truss strut connecting sphere to central shafts
        g.draw_tube((cx, sy_small, cz), (sx_s, sy_small, sz_s), 1.1, 1.1, b_silver)
        # Glowing ruby-pink glass sphere with luminous pearlescent core
        g.draw_sphere(sx_s, sy_small, sz_s, 4.4, b_mag_g, hollow=False)
        g.draw_sphere(sx_s, sy_small, sz_s, 3.1, b_pearl, hollow=False)
        # Crisp white equatorial ring around each small sphere
        g.draw_cylinder(sx_s, sz_s, sy_small, sy_small, 4.6, b_white, r_inner=3.9)

    # Helper for high-detail Oriental Pearl Main Spheres (faceted glowing magenta-pink geodesic look!)
    def build_pearl_sphere(cy: int, radius: float, has_revolving_restaurant: bool = False):
        ir = int(math.ceil(radius + 2))
        xs = np.arange(cx - ir, cx + ir + 1, dtype=np.float32)[None, None, :] - cx
        ys = np.arange(cy - ir, cy + ir + 1, dtype=np.float32)[:, None, None] - cy
        zs = np.arange(cz - ir, cz + ir + 1, dtype=np.float32)[None, :, None] - cz
        d = np.sqrt(xs * xs + ys * ys + zs * zs)
        ang = np.arctan2(zs, xs)

        in_sph = d <= radius + 0.3
        shell = in_sph & (d >= radius - 1.55)
        inner_glow = in_sph & (d < radius - 1.55) & (d >= radius - 2.65)
        hollow_core = d < radius - 2.65

        sl = g.blocks[
            cy - ir - g.min_y : cy + ir + 1 - g.min_y,
            cz - ir - g.min_z : cz + ir + 1 - g.min_z,
            cx - ir - g.min_x : cx + ir + 1 - g.min_x,
        ]
        sl[hollow_core] = b_air

        # Luminous pearlescent inner glow shell so the giant spheres radiate unmistakable Shanghai magenta-pink light at night!
        sl[inner_glow] = b_pearl

        # Geodesic structural rings (latitude every 4 blocks + 12 meridians)
        lat_ring = (np.abs(ys % 4.0) < 0.6)
        meridian = (np.abs(np.sin(ang * 6.0)) > 0.96)
        equator_win = (np.abs(ys) <= 2.2)

        # Base magenta/pink/purple faceted glass cladding
        facet = ((np.floor(ang * 6.0).astype(np.int32) + np.floor(ys / 3.0).astype(np.int32)) % 3)
        skin = np.where(facet == 0, b_mag_g, np.where(facet == 1, b_pink_g, b_purp_g))
        skin = np.where(lat_ring | meridian, b_white, skin)

        if has_revolving_restaurant:
            # Glowing golden panoramic revolving restaurant belt right around equator!
            skin = np.where(equator_win & (~meridian), b_warm_g, skin)
            # Equatorial glowing white-gold accent ring
            eq_rim = (np.abs(np.abs(ys) - 2.6) < 0.65)
            skin = np.where(eq_rim, b_ochre, skin)
        else:
            # Lower sphere panoramic sightseeing window belt
            skin = np.where(equator_win & (~meridian), b_clear_g, skin)
            eq_rim = (np.abs(np.abs(ys) - 2.8) < 0.65)
            skin = np.where(eq_rim, b_pearl, skin)

        sl[shell] = skin[shell]

        # Walkable interior observation deck floors inside the sphere!
        for dy_deck in (-6, 0, 6):
            if abs(dy_deck) < radius - 3:
                r_deck = math.sqrt(max(1.0, (radius - 2.2) ** 2 - dy_deck ** 2))
                g.draw_cylinder(cx, cz, cy + dy_deck, cy + dy_deck, r_deck, b_quartz)
                g.draw_cylinder(cx, cz, cy + dy_deck, cy + dy_deck, r_deck - 1.0, b_sea, r_inner=r_deck - 2.2)

    # 6. Lower Main Sphere (下球体, centered at Y = +20, radius 17.5!)
    build_pearl_sphere(lower_sphere_y, 17.5, has_revolving_restaurant=False)

    # 7. Upper Main Sphere (上球体, centered at Y = +92, radius 13.5!)
    build_pearl_sphere(upper_sphere_y, 13.5, has_revolving_restaurant=True)
    # Iconic 259m Cantilevered Transparent Glass Sightseeing Corridor Ring around base of Upper Sphere!
    ring_y = upper_sphere_y - 9
    g.draw_cylinder(cx, cz, ring_y, ring_y, 15.2, b_clear_g, r_inner=10.5)
    g.draw_cylinder(cx, cz, ring_y, ring_y, 15.6, b_white, r_inner=14.8)
    g.draw_cylinder(cx, cz, ring_y + 1, ring_y + 3, 15.4, b_clear_g, r_inner=14.6)
    g.draw_cylinder(cx, cz, ring_y + 1, ring_y + 3, 14.4, b_air, r_inner=10.8)
    g.draw_cylinder(cx, cz, ring_y + 4, ring_y + 4, 15.5, b_pearl, r_inner=11.0)

    # 8. Upper Central Core Shaft (Y = 104..134) & Space Capsule (太空舱 at Y = +134, radius 6.6!)
    g.draw_cylinder(cx, cz, upper_sphere_y + 11, capsule_y - 5, 3.6, b_white, r_inner=2.1)
    # 4 vertical glowing magenta-white neon ribs ascending to the Space Capsule
    for k in range(4):
        ang = math.radians(k * 90 + 45)
        rx = int(round(cx + math.cos(ang) * 3.6))
        rz = int(round(cz + math.sin(ang) * 3.6))
        for y in range(upper_sphere_y + 12, capsule_y - 4):
            g.set_block(rx, y, rz, b_pearl if y % 2 == 0 else b_magenta)

    # Space Capsule Sphere
    g.draw_sphere(cx, capsule_y, cz, 6.6, b_mag_g, hollow=True, shell_thickness=1.6)
    g.draw_sphere(cx, capsule_y, cz, 5.2, b_pearl, hollow=True, shell_thickness=1.2)
    g.draw_cylinder(cx, cz, capsule_y - 1, capsule_y + 1, 6.8, b_clear_g, r_inner=5.8)
    g.draw_cylinder(cx, cz, capsule_y - 2, capsule_y - 2, 6.7, b_white, r_inner=5.5)
    g.draw_cylinder(cx, cz, capsule_y + 2, capsule_y + 2, 6.7, b_white, r_inner=5.5)

    # 9. Broadcast Antenna Mast & Red/White Aviation Stripes (Y = +140..+195)
    spire_base = capsule_y + 6
    spire_top = y0 + 234  # Y = +195
    for y in range(spire_base, spire_top + 1):
        t = (y - spire_base) / float(spire_top - spire_base)
        r_s = 2.8 * (1.0 - t)
        # Classic red-and-white broadcast spire bands
        band = ((y - spire_base) // 5) % 2
        blk = b_red if band == 0 else b_white
        if r_s >= 1.2:
            g.draw_cylinder(cx, cz, y, y, r_s, blk)
        elif r_s >= 0.45:
            g.set_block(cx, y, cz, blk)
            if y % 6 == 0:
                # Microwave dish / beacon collar
                g.set_block(cx + 1, y, cz, b_pearl)
                g.set_block(cx - 1, y, cz, b_pearl)
                g.set_block(cx, y, cz + 1, b_pearl)
                g.set_block(cx, y, cz - 1, b_pearl)
        else:
            g.set_block(cx, y, cz, b_bars)
    # Bright glowing top aviation beacon
    g.set_block(cx, spire_top, cz, b_ochre)
    g.set_block(cx, spire_top + 1, cz, g.b("end_rod[facing=up]"))


def build_jin_mao_tower(g: WorldGrid, cx: int = 125, cz: int = 92) -> None:
    """
    Build Jin Mao Tower (金茂大厦 / Neo-Chinese Pagoda, 420.5m -> 210 blocks, Y=-39..+171).
    Signature details:
    - Grand 6-story stone-and-glass podium with soaring glazed atrium
    - Authentic 13-tier stepped setback pagoda progression (following SOM's iconic '8' ratio!)
    - Stepped cross-plan / notched-corner steel & silver-blue glass lattice ribs
    - Glowing golden-amber recessed vertical corner channels & tier setback lighting
    - Hollow 33-story Grand Hyatt Sky Atrium inside upper shaft (Y=+46..+116) with illuminated rings!
    - Iconic stepped octagonal glowing pagoda crown & gleaming spire reaching Y=+171!
    """
    print("  [Landmark 4/4] Building Jin Mao Tower (金茂大厦, H=210 blocks)...")
    y0 = SIDEWALK_Y

    b_quartz = g.b("smooth_quartz")
    b_white = g.b("white_concrete")
    b_silver = g.b("light_gray_concrete")
    b_iron = g.b("iron_block")
    b_steel = g.b("gray_concrete")
    b_glass_ice = g.b("light_blue_stained_glass")
    b_glass_white = g.b("white_stained_glass")
    b_glass_cyan = g.b("cyan_stained_glass")
    b_ochre = g.b("ochre_froglight")
    b_gold = g.b("gold_block")
    b_sea = g.b("sea_lantern")
    b_air = g.b("air")
    b_end_rod = g.b("end_rod[facing=up]")

    # 1. Podium Plaza & 6-Story Grand Podium (Y = -39..-24)
    g.fill(cx - 24, y0, cz - 24, cx + 24, y0, cz + 24, "polished_andesite")
    g.fill(cx - 21, y0, cz - 21, cx + 21, y0, cz + 21, b_quartz)
    for dy in range(1, 15):
        y = y0 + dy
        blk = b_quartz if dy % 4 == 0 or dy == 14 else b_glass_ice
        g.fill_hollow_box(cx - 21, y, cz - 21, cx + 21, y, cz + 21, blk)
    # Podium skylight roof
    g.fill(cx - 21, y0 + 15, cz - 21, cx + 21, y0 + 15, cz + 21, b_silver)
    g.fill(cx - 17, y0 + 15, cz - 17, cx + 17, y0 + 15, cz + 17, b_glass_white)

    # 2. Authentic 13-Tier Diminishing Setback Pagoda Shaft (total shaft height 164 blocks: Y = -38..+126)
    # Diminishing tier heights inspired directly by Jin Mao's 16, 14, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1 floor rhythm!
    tiers = [
        # (tier_height, half_main_square, wing_half_width, wing_protrusion)
        (26, 16, 8, 2),
        (23, 15, 8, 2),
        (20, 14, 7, 2),
        (17, 13, 7, 2),
        (15, 12, 6, 2),
        (13, 11, 6, 2),
        (11, 10, 5, 2),
        (10, 9, 5, 1),
        (9, 8, 4, 1),
        (7, 7, 4, 1),
        (6, 6, 3, 1),
        (5, 5, 3, 1),
        (4, 4, 2, 1),
    ]
    # Sum of tier heights = 166 blocks -> shaft reaches Y = -39 + 166 = +127!

    cur_y = y0 + 1
    atrium_y0 = 46   # Grand Hyatt iconic 33-story hollow sky-atrium!
    atrium_y1 = 114

    for t_idx, (th, h_sq, w_half, w_ext) in enumerate(tiers):
        outer_r = h_sq + w_ext
        xs = np.arange(cx - outer_r, cx + outer_r + 1, dtype=np.int32)[None, :] - cx
        zs = np.arange(cz - outer_r, cz + outer_r + 1, dtype=np.int32)[:, None] - cz
        ax = np.abs(xs)
        az = np.abs(zs)

        # Classic Jin Mao stepped cross-plan: central square + 4 cardinal protruding ribs + notched corners!
        in_sq = (ax <= h_sq) & (az <= h_sq) & ~((ax >= h_sq - 1) & (az >= h_sq - 1))
        in_x_wing = (ax <= outer_r) & (az <= w_half)
        in_z_wing = (az <= outer_r) & (ax <= w_half)
        in_plan = in_sq | in_x_wing | in_z_wing

        # Compute exact perimeter shell
        interior = np.zeros_like(in_plan)
        interior[1:-1, 1:-1] = (
            in_plan[1:-1, 1:-1]
            & in_plan[:-2, 1:-1]
            & in_plan[2:, 1:-1]
            & in_plan[1:-1, :-2]
            & in_plan[1:-1, 2:]
        )
        shell = in_plan & (~interior)
        # Stepped recessed corners (for Jin Mao's glowing golden corner channels!)
        recess_corner = shell & (ax >= h_sq - 2) & (az >= h_sq - 2)

        x_slice = slice(cx - outer_r - g.min_x, cx + outer_r + 1 - g.min_x)
        z_slice = slice(cz - outer_r - g.min_z, cz + outer_r + 1 - g.min_z)

        for dy in range(th):
            y = cur_y + dy
            layer = g.blocks[y - g.min_y, z_slice, x_slice]
            layer[in_plan] = b_air

            is_setback_top = (dy == th - 1)
            is_floor = (dy % 4 == 0)

            # Interior: either standard office floors or the breathtaking hollow Grand Hyatt Sky Atrium!
            if atrium_y0 <= y <= atrium_y1 and h_sq >= 8:
                r_atr = min(h_sq - 3, 6)
                in_atrium = (ax <= r_atr) & (az <= r_atr) & ((ax + az) <= int(r_atr * 1.45))
                atr_ring = (~in_atrium) & interior
                if is_floor:
                    layer[atr_ring] = b_quartz
                    # Illuminated golden gallery balcony rim circling the Grand Hyatt atrium!
                    balc = atr_ring & (ax <= r_atr + 1) & (az <= r_atr + 1)
                    layer[balc] = b_ochre
                else:
                    # Gold balustrades around atrium void
                    balc_rail = atr_ring & (ax <= r_atr + 1) & (az <= r_atr + 1) & (dy % 4 == 1)
                    layer[balc_rail] = b_gold
            elif is_floor:
                layer[interior] = b_silver
                # Subtle warm interior glow near windows
                win_lit = interior & ((ax >= h_sq - 2) | (az >= h_sq - 2)) & (((xs + zs + y) % 5) < 3)
                layer[win_lit] = b_ochre

            # Exterior Facade: Jin Mao's crisp stainless-steel vertical lattice ribs & reflective silver-blue glass
            if is_setback_top:
                # Iconic horizontal glowing pagoda tier cornice!
                layer[in_plan] = b_quartz
                layer[shell] = b_white
                # Golden pagoda setback uplighting rim!
                layer[recess_corner] = b_ochre
                if t_idx >= 3:
                    # Accent light band on upper pagoda setbacks
                    eave_glow = shell & ((ax == outer_r) | (az == outer_r)) & ((xs + zs) % 2 == 0)
                    layer[eave_glow] = b_ochre
            elif is_floor:
                layer[shell] = b_iron
                layer[recess_corner] = b_ochre
            else:
                # Crisp alternating vertical stainless-steel ribs every 2 blocks!
                v_rib = ((ax % 2 == 0) & (az >= h_sq - 1)) | ((az % 2 == 0) & (ax >= h_sq - 1)) | (ax == outer_r) & (az % 2 == 0) | (az == outer_r) & (ax % 2 == 0)
                pane = np.where(v_rib, b_silver, np.where((xs + zs + y) % 3 == 0, b_glass_cyan, b_glass_ice))
                layer[shell] = pane[shell]
                # Warm glowing vertical gold accent strips tucked inside the stepped corner notches
                if dy % 2 == 0:
                    layer[recess_corner] = b_ochre
                else:
                    layer[recess_corner] = b_gold

        cur_y += th

    # 3. Iconic Stepped Octagonal Pagoda Crown (Y = +127..+149) & Gleaming Spire (Y = +150..+171)
    crown_tiers = [(6, 5), (5, 4), (4, 3), (4, 2), (3, 1)]
    for h_c, r_c in crown_tiers:
        for dy in range(h_c):
            y = cur_y + dy
            for oz in range(-r_c, r_c + 1):
                for ox in range(-r_c, r_c + 1):
                    if abs(ox) + abs(oz) <= int(r_c * 1.45) + 1:
                        is_edge = (abs(ox) == r_c) or (abs(oz) == r_c) or (abs(ox) + abs(oz) >= int(r_c * 1.45))
                        if dy == h_c - 1:
                            g.set_block(cx + ox, y, cz + oz, b_ochre if is_edge else b_white)
                        elif is_edge:
                            g.set_block(cx + ox, y, cz + oz, b_iron if (ox + oz) % 2 == 0 else b_glass_white)
                        else:
                            g.set_block(cx + ox, y, cz + oz, b_ochre)
        cur_y += h_c

    # Gleaming Stainless-Steel Pagoda Needle Spire up to Y = +171
    spire_top = y0 + 210  # Y = +171
    for y in range(cur_y, spire_top + 1):
        t = (y - cur_y) / max(1.0, float(spire_top - cur_y))
        if t < 0.35:
            g.fill(cx - 1, y, cz - 1, cx + 1, y, cz + 1, b_iron)
            if y % 3 == 0:
                g.set_block(cx, y, cz, b_ochre)
        elif t < 0.72:
            g.set_block(cx, y, cz, b_iron if y % 3 != 0 else b_ochre)
        else:
            g.set_block(cx, y, cz, b_end_rod)
    g.set_block(cx, spire_top + 1, cz, b_sea)

    # Grand Podium Entrance facing South-East toward Three-Piece Suite Plaza
    g.fill(cx - 4, y0 + 1, cz + 19, cx + 4, y0 + 7, cz + 22, b_air)
    g.fill(cx - 5, y0 + 8, cz + 20, cx + 5, y0 + 8, cz + 23, b_quartz)
    g.fill(cx - 3, y0 + 7, cz + 21, cx + 3, y0 + 7, cz + 22, b_ochre)
