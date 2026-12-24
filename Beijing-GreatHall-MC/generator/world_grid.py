"""
High-Speed NumPy 3D Block Grid & Architectural Primitives for 1:1 Scale
Great Hall of the People (北京人民大会堂 1:1 完美复刻).

Coordinates:
- X in [-192, 240) -> 432m E-W (West Road -> 206m Great Hall -> East Plaza -> Tiananmen West Road)
- Z in [-256, 256) -> 512m N-S (North Avenue -> 336m Great Hall -> South Avenue)
- Y in [-16, 80)   -> 96m active height (Basement Y=-5..4, Plinth Y=0..5, Building Y=5..47)

Guarantees 100% canonical vanilla 1.20.4 block states so Minecraft Java 26.4.1
Upgrade-and-Play converts cleanly with zero warnings!
"""

from __future__ import annotations

import math
import os
from typing import Dict, List, Optional, Tuple

import numpy as np

from anvil import build_chunk_nbt, export_entities_anvil, make_palette_entry, write_region_file


def parse_block_spec(spec: str) -> Tuple[str, Optional[Dict[str, str]]]:
    if "[" in spec:
        name, rest = spec.split("[", 1)
        rest = rest.rstrip("]")
        props = {}
        for part in rest.split(","):
            if not part:
                continue
            k, v = part.split("=", 1)
            props[k.strip()] = v.strip()
    else:
        name = spec
        props = None
    name = name.strip()
    if ":" not in name:
        name = "minecraft:" + name
    return name, props


def canonical_spec(name: str, props: Optional[Dict[str, str]]) -> str:
    if not props:
        return name
    p = ",".join(f"{k}={v}" for k, v in sorted(props.items()))
    return f"{name}[{p}]"


class WorldGrid:
    def __init__(
        self,
        min_x: int = -192,
        max_x: int = 240,
        min_z: int = -256,
        max_z: int = 256,
        min_y: int = -16,
        max_y: int = 80,
    ):
        assert min_x % 16 == 0 and max_x % 16 == 0
        assert min_z % 16 == 0 and max_z % 16 == 0
        assert min_y % 16 == 0 and max_y % 16 == 0
        self.min_x = min_x
        self.max_x = max_x
        self.min_z = min_z
        self.max_z = max_z
        self.min_y = min_y
        self.max_y = max_y
        self.sx = max_x - min_x
        self.sz = max_z - min_z
        self.sy = max_y - min_y

        self.blocks = np.zeros((self.sy, self.sz, self.sx), dtype=np.uint16)
        self.biomes = np.zeros((self.sz // 4, self.sx // 4), dtype=np.uint8)
        self.biome_to_id: Dict[str, int] = {}
        self.biome_names: List[str] = []
        self.bid("minecraft:plains")

        self.spec_to_id: Dict[str, int] = {}
        self.id_to_entry: List[Tuple[str, Optional[Dict[str, str]]]] = []
        self.b("minecraft:air")
        self.text_displays: List[dict] = []

    def add_text_display(
        self,
        x: float,
        y: float,
        z: float,
        yaw: float,
        text: str,
        color: str = "#FFD700",
        bold: bool = True,
        scale_x: float = 2.4,
        scale_y: float = 2.4,
        background: int = 0xD8221010,
        shadow: bool = True,
        view_range: float = 3.0,
        line_width: int = 800,
    ) -> None:
        self.text_displays.append(
            {
                "x": x,
                "y": y,
                "z": z,
                "yaw": yaw,
                "text": text,
                "color": color,
                "bold": bold,
                "scale_x": scale_x,
                "scale_y": scale_y,
                "background": background,
                "shadow": shadow,
                "view_range": view_range,
                "line_width": line_width,
            }
        )

    def export_entities(self, entities_dir: str) -> Dict[str, int]:
        return export_entities_anvil(entities_dir, self.text_displays)

    def bid(self, biome_name: str) -> int:
        if ":" not in biome_name:
            biome_name = "minecraft:" + biome_name
        idx = self.biome_to_id.get(biome_name)
        if idx is None:
            idx = len(self.biome_names)
            self.biome_to_id[biome_name] = idx
            self.biome_names.append(biome_name)
        return idx

    def b(self, spec: str) -> int:
        """Register block state with complete canonical vanilla 1.20.4 properties."""
        name, props = parse_block_spec(spec)
        if name.endswith("_leaves"):
            props = dict(props or {})
            props.setdefault("distance", "7")
            props.setdefault("persistent", "true")
            props.setdefault("waterlogged", "false")
        elif name == "minecraft:water":
            props = dict(props or {})
            props.setdefault("level", "0")
        elif name == "minecraft:grass_block":
            props = dict(props or {})
            props.setdefault("snowy", "false")
        elif (
            name.endswith("_log")
            or name.endswith("_wood")
            or name.endswith("_stem")
            or name.endswith("_hyphae")
            or name == "minecraft:quartz_pillar"
            or name == "minecraft:purpur_pillar"
            or name == "minecraft:bamboo_block"
            or name == "minecraft:stripped_bamboo_block"
            or name == "minecraft:polished_basalt"
            or name == "minecraft:basalt"
            or name == "minecraft:bone_block"
            or name == "minecraft:ochre_froglight"
            or name == "minecraft:pearlescent_froglight"
            or name == "minecraft:verdant_froglight"
        ):
            props = dict(props or {})
            props.setdefault("axis", "y")
        elif name.endswith("_slab"):
            props = dict(props or {})
            props.setdefault("type", "bottom")
            props.setdefault("waterlogged", "false")
        elif name.endswith("_stairs"):
            props = dict(props or {})
            props.setdefault("facing", "north")
            props.setdefault("half", "bottom")
            props.setdefault("shape", "straight")
            props.setdefault("waterlogged", "false")
        elif name.endswith("_trapdoor"):
            props = dict(props or {})
            props.setdefault("facing", "north")
            props.setdefault("half", "bottom")
            props.setdefault("open", "false")
            props.setdefault("powered", "false")
            props.setdefault("waterlogged", "false")
        elif name in ("minecraft:lantern", "minecraft:soul_lantern"):
            props = dict(props or {})
            props.setdefault("hanging", "false")
            props.setdefault("waterlogged", "false")
        elif name == "minecraft:chain":
            props = dict(props or {})
            props.setdefault("axis", "y")
            props.setdefault("waterlogged", "false")
        elif name == "minecraft:end_rod":
            props = dict(props or {})
            props.setdefault("facing", "up")
        elif name == "minecraft:lectern":
            props = dict(props or {})
            props.setdefault("facing", "south")
            props.setdefault("has_book", "true")
            props.setdefault("powered", "false")
        elif name == "minecraft:decorated_pot":
            props = dict(props or {})
            props.setdefault("cracked", "false")
            props.setdefault("facing", "south")
            props.setdefault("waterlogged", "false")
        elif name == "minecraft:redstone_lamp":
            props = dict(props or {})
            props.setdefault("lit", "false")
        elif name == "minecraft:bamboo":
            props = dict(props or {})
            props.setdefault("age", "1")
            props.setdefault("leaves", "small")
            props.setdefault("stage", "0")
        elif name == "minecraft:lightning_rod":
            props = dict(props or {})
            props.setdefault("facing", "up")
            props.setdefault("powered", "false")
            props.setdefault("waterlogged", "false")
        elif name == "minecraft:bell":
            props = dict(props or {})
            props.setdefault("attachment", "ceiling")
            props.setdefault("facing", "north")
            props.setdefault("powered", "false")
        elif name == "minecraft:anvil":
            props = dict(props or {})
            props.setdefault("facing", "north")
        elif name == "minecraft:loom":
            props = dict(props or {})
            props.setdefault("facing", "north")
        elif name.endswith("_glazed_terracotta"):
            props = dict(props or {})
            props.setdefault("facing", "north")
        elif name.endswith("_banner") and not name.endswith("_wall_banner"):
            props = dict(props or {})
            props.setdefault("rotation", "0")
        elif name.endswith("_wall_banner"):
            props = dict(props or {})
            props.setdefault("facing", "north")
        elif name.endswith("_wall"):
            if props:
                props = dict(props)
                props.setdefault("east", "none")
                props.setdefault("north", "none")
                props.setdefault("south", "none")
                props.setdefault("west", "none")
                props.setdefault("up", "true")
                props.setdefault("waterlogged", "false")
        elif (
            name.endswith("_glass_pane")
            or name == "minecraft:glass_pane"
            or name == "minecraft:iron_bars"
            or name.endswith("_fence")
        ):
            if props:
                props = dict(props)
                props.setdefault("waterlogged", "false")

        key = canonical_spec(name, props)
        idx = self.spec_to_id.get(key)
        if idx is None:
            idx = len(self.id_to_entry)
            self.spec_to_id[key] = idx
            self.id_to_entry.append((name, props))
        return idx

    def set_block(self, x: int, y: int, z: int, blk: int | str) -> None:
        if self.min_x <= x < self.max_x and self.min_y <= y < self.max_y and self.min_z <= z < self.max_z:
            bid = blk if isinstance(blk, int) else self.b(blk)
            self.blocks[y - self.min_y, z - self.min_z, x - self.min_x] = bid

    def get_block(self, x: int, y: int, z: int) -> int:
        if self.min_x <= x < self.max_x and self.min_y <= y < self.max_y and self.min_z <= z < self.max_z:
            return int(self.blocks[y - self.min_y, z - self.min_z, x - self.min_x])
        return 0

    def fill(
        self,
        x0: int,
        y0: int,
        z0: int,
        x1: int,
        y1: int,
        z1: int,
        blk: int | str,
        only_air: bool = False,
    ) -> None:
        if x0 > x1:
            x0, x1 = x1, x0
        if y0 > y1:
            y0, y1 = y1, y0
        if z0 > z1:
            z0, z1 = z1, z0
        ix0 = max(0, x0 - self.min_x)
        ix1 = min(self.sx, x1 - self.min_x + 1)
        iy0 = max(0, y0 - self.min_y)
        iy1 = min(self.sy, y1 - self.min_y + 1)
        iz0 = max(0, z0 - self.min_z)
        iz1 = min(self.sz, z1 - self.min_z + 1)
        if ix0 >= ix1 or iy0 >= iy1 or iz0 >= iz1:
            return
        bid = blk if isinstance(blk, int) else self.b(blk)
        sl = self.blocks[iy0:iy1, iz0:iz1, ix0:ix1]
        if only_air:
            sl[sl == 0] = bid
        else:
            sl[:] = bid

    def fill_hollow_box(
        self,
        x0: int,
        y0: int,
        z0: int,
        x1: int,
        y1: int,
        z1: int,
        wall: int | str,
        floor: Optional[int | str] = None,
        roof: Optional[int | str] = None,
    ) -> None:
        w = wall if isinstance(wall, int) else self.b(wall)
        self.fill(x0, y0, z0, x1, y1, z0, w)
        self.fill(x0, y0, z1, x1, y1, z1, w)
        self.fill(x0, y0, z0, x0, y1, z1, w)
        self.fill(x1, y0, z0, x1, y1, z1, w)
        if floor is not None:
            self.fill(x0, y0, z0, x1, y0, z1, floor)
        if roof is not None:
            self.fill(x0, y1, z0, x1, y1, z1, roof)

    def draw_cylinder(
        self,
        cx: float,
        cz: float,
        y0: int,
        y1: int,
        r_outer: float,
        blk: int | str,
        r_inner: float = 0.0,
    ) -> None:
        bid = blk if isinstance(blk, int) else self.b(blk)
        x0 = max(self.min_x, int(math.floor(cx - r_outer - 1)))
        x1 = min(self.max_x - 1, int(math.ceil(cx + r_outer + 1)))
        z0 = max(self.min_z, int(math.floor(cz - r_outer - 1)))
        z1 = min(self.max_z - 1, int(math.ceil(cz + r_outer + 1)))
        iy0 = max(0, y0 - self.min_y)
        iy1 = min(self.sy, y1 - self.min_y + 1)
        if x0 > x1 or z0 > z1 or iy0 >= iy1:
            return
        xs = np.arange(x0, x1 + 1, dtype=np.float32) - cx
        zs = np.arange(z0, z1 + 1, dtype=np.float32) - cz
        dist2 = zs[:, None] ** 2 + xs[None, :] ** 2
        mask = dist2 <= (r_outer + 0.22) ** 2
        if r_inner > 0:
            mask &= dist2 >= (r_inner - 0.22) ** 2
        sl = self.blocks[iy0:iy1, z0 - self.min_z : z1 - self.min_z + 1, x0 - self.min_x : x1 - self.min_x + 1]
        sl[:, mask] = bid

    def draw_monumental_column(
        self,
        cx: int,
        cz: int,
        y_base: int,
        y_top: int,
        radius: float = 1.15,
        shaft_blk: str = "polished_diorite",
        flute_blk: str = "quartz_pillar",
        base_blk: str = "polished_granite",
        capital_blk: str = "smooth_sandstone",
        gold_accent: bool = True,
    ) -> None:
        """
        Draw a Great Hall of the People classical-Chinese monumental column:
        - Red/granite carved Sumi plinth base (2m tall)
        - Pale-gray fluted marble/diorite cylindrical shaft
        - Carved lotus-petal & golden capital flare at top (3m tall)
        """
        # Plinth base
        self.fill(cx - 1, y_base, cz - 1, cx + 1, y_base, cz + 1, base_blk)
        self.draw_cylinder(cx, cz, y_base + 1, y_base + 1, radius + 0.1, base_blk)
        if gold_accent:
            self.draw_cylinder(cx, cz, y_base + 2, y_base + 2, radius + 0.05, "smooth_quartz")
            shaft_y0 = y_base + 3
        else:
            shaft_y0 = y_base + 2

        # Main cylindrical shaft with vertical fluting accents
        shaft_y1 = max(shaft_y0, y_top - 3)
        self.draw_cylinder(cx, cz, shaft_y0, shaft_y1, radius, shaft_blk)
        if radius >= 1.0:
            for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                self.fill(cx + dx, shaft_y0, cz + dz, cx + dx, shaft_y1, cz + dz, flute_blk)

        # Capital collar + lotus-petal flare + abacus
        cap_y = shaft_y1 + 1
        if cap_y <= y_top:
            self.draw_cylinder(cx, cz, cap_y, cap_y, radius + 0.1, "gold_block" if gold_accent else capital_blk)
        if cap_y + 1 <= y_top:
            self.fill(cx - 1, cap_y + 1, cz - 1, cx + 1, cap_y + 1, cz + 1, capital_blk)
            if gold_accent:
                for dx, dz in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
                    self.set_block(cx + dx, cap_y + 1, cz + dz, "gold_block")
        if cap_y + 2 <= y_top:
            self.fill(cx - 1, cap_y + 2, cz - 1, cx + 1, y_top, cz + 1, "smooth_quartz")

    def draw_crystal_chandelier(
        self,
        cx: int,
        cz: int,
        y_ceiling: int,
        drop: int = 4,
        radius: int = 2,
        style: str = "crystal",
    ) -> None:
        """Draw a luminous multi-tiered crystal / palace-lantern / floral chandelier hanging from y_ceiling."""
        # Suspension chain / gold rod
        for y in range(y_ceiling - drop + 1, y_ceiling):
            self.set_block(cx, y, cz, "chain" if style != "gold" else "end_rod[facing=down]")
        y_body = y_ceiling - drop
        self.set_block(cx, y_ceiling - 1, cz, "gold_block")
        if radius <= 1:
            self.set_block(cx, y_body + 1, cz, "gold_block")
            self.set_block(cx, y_body, cz, "ochre_froglight")
            for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                self.set_block(cx + dx, y_body, cz + dz, "white_stained_glass" if style == "crystal" else "yellow_stained_glass")
                self.set_block(cx + dx, y_body - 1, cz + dz, "lantern[hanging=true]")
        else:
            # Upper tier ring
            for dx in range(-radius, radius + 1):
                for dz in range(-radius, radius + 1):
                    d = math.hypot(dx, dz)
                    if abs(d - radius) <= 0.55:
                        self.set_block(cx + dx, y_body + 1, cz + dz, "gold_block" if (dx + dz) % 2 == 0 else "ochre_froglight")
                        self.set_block(cx + dx, y_body, cz + dz, "white_stained_glass" if style == "crystal" else "yellow_stained_glass")
                        if abs(dx) == radius or abs(dz) == radius:
                            self.set_block(cx + dx, y_body - 1, cz + dz, "end_rod[facing=down]")
                    elif d <= radius - 0.8:
                        self.set_block(cx + dx, y_body + 1, cz + dz, "sea_lantern")
            # Lower center crystal pendant
            self.set_block(cx, y_body, cz, "ochre_froglight")
            self.set_block(cx, y_body - 1, cz, "sea_lantern")
            self.set_block(cx, y_body - 2, cz, "end_rod[facing=down]")

    def draw_national_emblem(
        self,
        cx: int,
        cy: int,
        cz: int,
        facing: str = "east",
        radius: int = 4,
    ) -> None:
        """
        Draw a rich, recognizable National Emblem of China (中华人民共和国国徽):
        - Crimson circular disc framed by golden wheat ears & cogwheel at base
        - Five golden stars arching across the top (large central star + 4 flanking stars)
        - Golden Tiananmen Gate silhouette in the lower-center!
        facing: 'east' (placed on YZ plane at x=cx, facing +X), 'west' (facing -X),
                'south' (placed on XY plane at z=cz, facing +Z), 'north' (facing -Z).
        """
        for dv in range(-radius, radius + 1):
            for dh in range(-radius, radius + 1):
                d = math.hypot(dh, dv)
                if d > radius + 0.35:
                    continue
                # Outer golden rim (wheat ears + cogwheel at bottom)
                if d >= radius - 0.75:
                    if dv < -radius + 2 and abs(dh) <= 2:
                        blk = "raw_gold_block" if (dh % 2 == 0) else "gold_block"  # cogwheel teeth
                    else:
                        blk = "gold_block" if ((dh + dv) % 2 == 0) else "yellow_concrete"  # wheat ears
                else:
                    blk = "red_concrete"
                    # Top big star + 4 flanking stars
                    if dv == radius - 2 and dh == 0:
                        blk = "ochre_froglight"
                    elif dv == radius - 3 and abs(dh) in (1, 2):
                        blk = "gold_block"
                    # Tiananmen Gate silhouette in lower center
                    elif dv in (-1, -2) and abs(dh) <= max(1, radius - 2):
                        blk = "gold_block" if (dv == -1 or abs(dh) != 0) else "red_stained_glass"
                    elif dv == 0 and abs(dh) <= max(1, radius - 3):
                        blk = "yellow_concrete"  # Tiananmen double roof!

                if facing in ("east", "west"):
                    self.set_block(cx, cy + dv, cz + dh, blk)
                    # Add slight 3D proud gold border for monumental depth
                    if d >= radius - 0.75 and abs(dv) <= radius - 1:
                        off = 1 if facing == "east" else -1
                        if (dh + dv) % 2 == 0:
                            self.set_block(cx + off, cy + dv, cz + dh, "gold_block")
                else:
                    self.set_block(cx + dh, cy + dv, cz, blk)
                    if d >= radius - 0.75 and abs(dv) <= radius - 1:
                        off = 1 if facing == "south" else -1
                        if (dh + dv) % 2 == 0:
                            self.set_block(cx + dh, cy + dv, cz + off, "gold_block")

    def draw_staircase(
        self,
        x0: int,
        z0: int,
        y_start: int,
        y_end: int,
        width: int,
        ascend_dir: str,
        stair_blk: str = "smooth_quartz_stairs",
        solid_blk: str = "smooth_quartz",
        carpet_blk: Optional[str] = "red_carpet",
        railing_blk: Optional[str] = "diorite_wall",
    ) -> None:
        """
        Build a grand walkable monumental staircase from y_start up to y_end.
        ascend_dir: 'north' (-Z), 'south' (+Z), 'east' (+X), 'west' (-X).
        x0, z0 is the CENTER of the bottom step!
        """
        steps = y_end - y_start
        if steps <= 0:
            return
        half_w = width // 2
        facing_map = {"north": "north", "south": "south", "east": "east", "west": "west"}
        st_spec = f"{stair_blk}[facing={facing_map[ascend_dir]}]"

        for s in range(steps):
            y = y_start + s + 1
            for w in range(-half_w, half_w + 1):
                is_edge = (w == -half_w or w == half_w) and width >= 4
                if ascend_dir == "north":
                    bx, bz = x0 + w, z0 - s
                elif ascend_dir == "south":
                    bx, bz = x0 + w, z0 + s
                elif ascend_dir == "east":
                    bx, bz = x0 + s, z0 + w
                else:
                    bx, bz = x0 - s, z0 + w

                # Clear headroom above step
                self.fill(bx, y, bz, bx, y + 4, bz, "air")
                # Solid under-structure down to y_start
                self.fill(bx, y_start, bz, bx, y - 1, bz, solid_blk)
                if is_edge and railing_blk:
                    self.set_block(bx, y, bz, solid_blk)
                    self.set_block(bx, y + 1, bz, railing_blk)
                else:
                    self.set_block(bx, y, bz, st_spec)
                    if carpet_blk and abs(w) <= max(0, half_w - 2):
                        # Keep step cleanly walkable with stair block; carpet marks central landings
                        pass

    def draw_framed_mural(
        self,
        x0: int,
        y0: int,
        z0: int,
        width: int,
        height: int,
        facing: str,
        theme: str = "landscape",
        frame_blk: str = "dark_oak_planks",
    ) -> None:
        """
        Build an expressive regional Chinese tapestry / mural on a wall with mahogany frame.
        (x0, y0, z0) is the bottom-center of the mural plane.
        """
        half_w = width // 2
        themes = {
            "jiangshan": ("cyan_terracotta", "emerald_block", "green_terracotta", "snow_block", "orange_concrete", "red_concrete", "gold_block"),
            "landscape": ("light_blue_terracotta", "green_terracotta", "dark_prismarine", "white_concrete", "yellow_concrete", "cyan_concrete", "gold_block"),
            "imperial": ("red_terracotta", "gold_block", "yellow_concrete", "smooth_quartz", "orange_concrete", "red_concrete", "yellow_glazed_terracotta"),
            "ocean": ("blue_concrete", "light_blue_concrete", "cyan_concrete", "white_concrete", "yellow_concrete", "orange_concrete", "gold_block"),
            "snow": ("light_blue_concrete", "white_concrete", "snow_block", "light_gray_concrete", "red_concrete", "gold_block", "yellow_concrete"),
            "silkroad": ("orange_terracotta", "yellow_terracotta", "sandstone", "light_blue_concrete", "cyan_glazed_terracotta", "gold_block", "red_terracotta"),
            "modern": ("blue_terracotta", "cyan_concrete", "light_blue_stained_glass", "gold_block", "yellow_concrete", "orange_concrete", "white_concrete"),
            "bamboo": ("white_terracotta", "lime_terracotta", "green_concrete", "emerald_block", "moss_block", "gold_block", "cyan_terracotta"),
            "floral": ("pink_terracotta", "magenta_terracotta", "red_terracotta", "green_terracotta", "yellow_concrete", "white_concrete", "gold_block"),
        }
        sky, mtn1, mtn2, peak, sun, accent, gold = themes.get(theme, themes["landscape"])

        for dy in range(height):
            for dh in range(-half_w, half_w + 1):
                is_frame = dy == 0 or dy == height - 1 or dh == -half_w or dh == half_w
                if is_frame:
                    blk = gold if (dy in (0, height - 1) and dh in (-half_w, half_w)) else frame_blk
                else:
                    # Procedural artistic composition
                    u = (dh + half_w) / max(1, width - 1)  # 0..1
                    v = dy / max(1, height - 1)  # 0..1
                    ridge1 = 0.25 + 0.38 * abs(math.sin(u * 4.2 + 0.6))
                    ridge2 = 0.18 + 0.28 * abs(math.cos(u * 6.5 - 0.4))
                    sun_dist = math.hypot((u - 0.72) * 1.6, v - 0.76)

                    if theme == "jiangshan":
                        # Iconic 《江山如此多娇》: red sun upper-right, snowy Great Wall peaks left-center, emerald river valley right-lower, pine foreground
                        if sun_dist < 0.18:
                            blk = accent if sun_dist < 0.11 else sun
                        elif v > ridge1 + 0.08:
                            blk = "orange_terracotta" if v < 0.78 else "yellow_terracotta"
                        elif v > ridge1 - 0.12 and u < 0.55:
                            blk = peak  # Snowy northern mountain peaks!
                        elif v > ridge2:
                            blk = mtn1 if (dh + dy) % 3 == 0 else mtn2
                        elif v < 0.24 and u > 0.35:
                            blk = "cyan_concrete" if dy % 2 == 0 else "light_blue_concrete"  # Yangtze/Yellow river!
                        else:
                            blk = "dark_prismarine" if u < 0.28 else "green_terracotta"  # Pine silhouette & valley
                    else:
                        if sun_dist < 0.16:
                            blk = sun
                        elif v < 0.22:
                            blk = mtn2
                        elif v < ridge2:
                            blk = mtn1
                        elif v < ridge1:
                            blk = peak if v > 0.52 else accent
                        else:
                            blk = sky

                if facing in ("east", "west"):
                    self.set_block(x0, y0 + dy, z0 + dh, blk)
                else:
                    self.set_block(x0 + dh, y0 + dy, z0, blk)

    def set_biome_rect(self, x0: int, z0: int, x1: int, z1: int, biome: str) -> None:
        bid = self.bid(biome)
        bx0 = max(0, (x0 - self.min_x) // 4)
        bx1 = min(self.sx // 4, (x1 - self.min_x) // 4 + 1)
        bz0 = max(0, (z0 - self.min_z) // 4)
        bz1 = min(self.sz // 4, (z1 - self.min_z) // 4 + 1)
        if bx0 < bx1 and bz0 < bz1:
            self.biomes[bz0:bz1, bx0:bx1] = bid

    def auto_connect_fences_panes_walls(self) -> int:
        connect_panes: Dict[int, str] = {}
        connect_walls: Dict[int, str] = {}
        non_solid = {
            "minecraft:air",
            "minecraft:water",
            "minecraft:short_grass",
            "minecraft:lily_pad",
            "minecraft:lantern",
            "minecraft:soul_lantern",
            "minecraft:end_rod",
            "minecraft:chain",
            "minecraft:lightning_rod",
            "minecraft:bamboo",
            "minecraft:flower_pot",
            "minecraft:decorated_pot",
            "minecraft:lectern",
            "minecraft:bell",
            "minecraft:anvil",
        }
        solid_lut = np.ones(len(self.id_to_entry), dtype=bool)
        for bid, (name, props) in enumerate(self.id_to_entry):
            if (
                name.endswith("_glass_pane")
                or name == "minecraft:glass_pane"
                or name == "minecraft:iron_bars"
                or name.endswith("_fence")
            ):
                if not props:
                    connect_panes[bid] = name
                solid_lut[bid] = True
            elif name.endswith("_wall"):
                if not props:
                    connect_walls[bid] = name
                solid_lut[bid] = True
            elif (
                name in non_solid
                or name.endswith("_carpet")
                or name.endswith("_slab")
                or name.endswith("_stairs")
                or name.endswith("_trapdoor")
                or name.endswith("_leaves")
                or name.endswith("_banner")
                or name.endswith("_tulip")
                or name.startswith("minecraft:potted_")
                or name in ("minecraft:poppy", "minecraft:dandelion", "minecraft:cornflower", "minecraft:oxeye_daisy", "minecraft:allium", "minecraft:peony")
            ):
                solid_lut[bid] = False

        updated = 0
        if connect_panes:
            is_t = np.zeros(len(self.id_to_entry), dtype=bool)
            for tid in connect_panes:
                is_t[tid] = True
            ys, zs, xs = np.nonzero(is_t[self.blocks])
            if ys.size:
                north = np.zeros(ys.size, dtype=bool)
                south = np.zeros(ys.size, dtype=bool)
                west = np.zeros(ys.size, dtype=bool)
                east = np.zeros(ys.size, dtype=bool)
                m = zs > 0
                north[m] = solid_lut[self.blocks[ys[m], zs[m] - 1, xs[m]]]
                m = zs < self.sz - 1
                south[m] = solid_lut[self.blocks[ys[m], zs[m] + 1, xs[m]]]
                m = xs > 0
                west[m] = solid_lut[self.blocks[ys[m], zs[m], xs[m] - 1]]
                m = xs < self.sx - 1
                east[m] = solid_lut[self.blocks[ys[m], zs[m], xs[m] + 1]]
                bits = (
                    north.astype(np.uint8)
                    | (south.astype(np.uint8) << 1)
                    | (west.astype(np.uint8) << 2)
                    | (east.astype(np.uint8) << 3)
                )
                orig = self.blocks[ys, zs, xs]
                for tid, name in connect_panes.items():
                    tm = orig == tid
                    if not np.any(tm):
                        continue
                    for mv in range(16):
                        sub = tm & (bits == mv)
                        if np.any(sub):
                            props = {
                                "north": "true" if (mv & 1) else "false",
                                "south": "true" if (mv & 2) else "false",
                                "west": "true" if (mv & 4) else "false",
                                "east": "true" if (mv & 8) else "false",
                                "waterlogged": "false",
                            }
                            vid = self.b(canonical_spec(name, props))
                            self.blocks[ys[sub], zs[sub], xs[sub]] = vid
                            updated += int(np.sum(sub))

        if connect_walls:
            is_w = np.zeros(len(self.id_to_entry), dtype=bool)
            for tid in connect_walls:
                is_w[tid] = True
            ys, zs, xs = np.nonzero(is_w[self.blocks])
            if ys.size:
                if solid_lut.size < len(self.id_to_entry):
                    ext = np.ones(len(self.id_to_entry) - solid_lut.size, dtype=bool)
                    solid_lut = np.concatenate([solid_lut, ext])
                north = np.zeros(ys.size, dtype=bool)
                south = np.zeros(ys.size, dtype=bool)
                west = np.zeros(ys.size, dtype=bool)
                east = np.zeros(ys.size, dtype=bool)
                m = zs > 0
                north[m] = solid_lut[self.blocks[ys[m], zs[m] - 1, xs[m]]]
                m = zs < self.sz - 1
                south[m] = solid_lut[self.blocks[ys[m], zs[m] + 1, xs[m]]]
                m = xs > 0
                west[m] = solid_lut[self.blocks[ys[m], zs[m], xs[m] - 1]]
                m = xs < self.sx - 1
                east[m] = solid_lut[self.blocks[ys[m], zs[m], xs[m] + 1]]
                bits = (
                    north.astype(np.uint8)
                    | (south.astype(np.uint8) << 1)
                    | (west.astype(np.uint8) << 2)
                    | (east.astype(np.uint8) << 3)
                )
                orig = self.blocks[ys, zs, xs]
                for tid, name in connect_walls.items():
                    tm = orig == tid
                    if not np.any(tm):
                        continue
                    for mv in range(16):
                        sub = tm & (bits == mv)
                        if np.any(sub):
                            straight = (mv == 3) or (mv == 12)
                            props = {
                                "north": "low" if (mv & 1) else "none",
                                "south": "low" if (mv & 2) else "none",
                                "west": "low" if (mv & 4) else "none",
                                "east": "low" if (mv & 8) else "none",
                                "up": "false" if straight else "true",
                                "waterlogged": "false",
                            }
                            vid = self.b(canonical_spec(name, props))
                            self.blocks[ys[sub], zs[sub], xs[sub]] = vid
                            updated += int(np.sum(sub))
        return updated

    def export_anvil(self, region_dir: str) -> Dict[str, int]:
        os.makedirs(region_dir, exist_ok=True)
        n_states = len(self.id_to_entry)
        palette_entries = [make_palette_entry(name, props) for name, props in self.id_to_entry]

        world_surface_lut = np.ones(n_states, dtype=bool)
        motion_blocking_lut = np.ones(n_states, dtype=bool)
        motion_no_leaves_lut = np.ones(n_states, dtype=bool)
        ocean_floor_lut = np.ones(n_states, dtype=bool)

        non_motion = {
            "minecraft:air",
            "minecraft:short_grass",
            "minecraft:poppy",
            "minecraft:dandelion",
            "minecraft:cornflower",
            "minecraft:oxeye_daisy",
            "minecraft:red_tulip",
            "minecraft:pink_tulip",
            "minecraft:white_tulip",
            "minecraft:allium",
            "minecraft:peony",
        }
        for bid, (name, _) in enumerate(self.id_to_entry):
            if name == "minecraft:air":
                world_surface_lut[bid] = False
                motion_blocking_lut[bid] = False
                motion_no_leaves_lut[bid] = False
                ocean_floor_lut[bid] = False
            elif name == "minecraft:water":
                ocean_floor_lut[bid] = False
            elif name in non_motion or name.endswith("_banner"):
                motion_blocking_lut[bid] = False
                motion_no_leaves_lut[bid] = False
                ocean_floor_lut[bid] = False
            elif name.endswith("_leaves"):
                motion_no_leaves_lut[bid] = False

        cx0 = self.min_x >> 4
        cx1 = self.max_x >> 4
        cz0 = self.min_z >> 4
        cz1 = self.max_z >> 4

        region_chunks: Dict[Tuple[int, int], Dict[Tuple[int, int], bytes]] = {}
        total_chunks = 0

        for cz in range(cz0, cz1):
            z_off = (cz - cz0) * 16
            bz_off = (cz - cz0) * 4
            rz = cz >> 5
            lz = cz & 31
            for cx in range(cx0, cx1):
                x_off = (cx - cx0) * 16
                bx_off = (cx - cx0) * 4
                rx = cx >> 5
                lx = cx & 31

                c_blocks = self.blocks[:, z_off : z_off + 16, x_off : x_off + 16]
                c_biomes = self.biomes[bz_off : bz_off + 4, bx_off : bx_off + 4]

                raw_nbt = build_chunk_nbt(
                    cx=cx,
                    cz=cz,
                    chunk_blocks=c_blocks,
                    grid_min_y=self.min_y,
                    chunk_biomes=c_biomes,
                    palette_entries=palette_entries,
                    biome_names=self.biome_names,
                    world_surface_lut=world_surface_lut,
                    motion_blocking_lut=motion_blocking_lut,
                    motion_no_leaves_lut=motion_no_leaves_lut,
                    ocean_floor_lut=ocean_floor_lut,
                )
                region_chunks.setdefault((rx, rz), {})[(lx, lz)] = raw_nbt
                total_chunks += 1

        stats: Dict[str, int] = {"total_chunks": total_chunks, "total_bytes": 0}
        for (rx, rz), rchunks in sorted(region_chunks.items()):
            fname = f"r.{rx}.{rz}.mca"
            fpath = os.path.join(region_dir, fname)
            nbytes = write_region_file(fpath, rchunks)
            stats[fname] = nbytes
            stats["total_bytes"] += nbytes
        return stats
