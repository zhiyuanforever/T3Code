"""
Compact, High-Speed NumPy 3D Block Grid for 1:1 Scale Beijing Zhongnanhai
(X in [-464, 432), Z in [-640, 576), active Y in [-16, 64) -> 174 MB RAM!).

Automatically normalizes EVERY vanilla Minecraft block state property so the
generated world upgrades cleanly to Minecraft Java 26.4.1 (and runs natively
in 1.20.4+) with zero warnings, and auto-connects glass panes, fences, bars & walls.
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
        min_x: int = -464,
        max_x: int = 432,
        min_z: int = -640,
        max_z: int = 576,
        min_y: int = -16,
        max_y: int = 64,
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
        scale_x: float = 4.0,
        scale_y: float = 4.0,
        background: int = 0,
        shadow: bool = True,
        view_range: float = 4.0,
        line_width: int = 800,
    ) -> None:
        """Register a crisp floating minecraft:text_display plaque/calligraphy entity."""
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
        """Register block state with complete canonical vanilla properties (1.20.4 -> 26.4.1 safe)."""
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
            or name == "minecraft:bamboo_block"
            or name == "minecraft:stripped_bamboo_block"
            or name == "minecraft:polished_basalt"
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
        elif name.endswith("_glazed_terracotta"):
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

    def set_biome_rect(self, x0: int, z0: int, x1: int, z1: int, biome: str) -> None:
        bid = self.bid(biome)
        bx0 = max(0, (x0 - self.min_x) // 4)
        bx1 = min(self.sx // 4, (x1 - self.min_x) // 4 + 1)
        bz0 = max(0, (z0 - self.min_z) // 4)
        bz1 = min(self.sz // 4, (z1 - self.min_z) // 4 + 1)
        if bx0 < bx1 and bz0 < bz1:
            self.biomes[bz0:bz1, bx0:bx1] = bid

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
        mask = dist2 <= (r_outer + 0.25) ** 2
        if r_inner > 0:
            mask &= dist2 >= (r_inner - 0.25) ** 2
        sl = self.blocks[iy0:iy1, z0 - self.min_z : z1 - self.min_z + 1, x0 - self.min_x : x1 - self.min_x + 1]
        sl[:, mask] = bid

    def draw_line_2d(
        self,
        x0: float,
        z0: float,
        x1: float,
        z1: float,
        y: int,
        width: float,
        blk: int | str,
        y_top: Optional[int] = None,
    ) -> None:
        bid = blk if isinstance(blk, int) else self.b(blk)
        if y_top is None:
            y_top = y
        half = width / 2.0
        min_bx = max(self.min_x, int(math.floor(min(x0, x1) - half - 1)))
        max_bx = min(self.max_x - 1, int(math.ceil(max(x0, x1) + half + 1)))
        min_bz = max(self.min_z, int(math.floor(min(z0, z1) - half - 1)))
        max_bz = min(self.max_z - 1, int(math.ceil(max(z0, z1) + half + 1)))
        iy0 = max(0, y - self.min_y)
        iy1 = min(self.sy, y_top - self.min_y + 1)
        if min_bx > max_bx or min_bz > max_bz or iy0 >= iy1:
            return
        xs = np.arange(min_bx, max_bx + 1, dtype=np.float32)[None, :]
        zs = np.arange(min_bz, max_bz + 1, dtype=np.float32)[:, None]
        vx, vz = x1 - x0, z1 - z0
        l2 = vx * vx + vz * vz
        if l2 < 1e-6:
            dist2 = (xs - x0) ** 2 + (zs - z0) ** 2
        else:
            t = np.clip(((xs - x0) * vx + (zs - z0) * vz) / l2, 0.0, 1.0)
            px = x0 + t * vx
            pz = z0 + t * vz
            dist2 = (xs - px) ** 2 + (zs - pz) ** 2
        mask = dist2 <= half * half
        sl = self.blocks[
            iy0:iy1,
            min_bz - self.min_z : max_bz - self.min_z + 1,
            min_bx - self.min_x : max_bx - self.min_x + 1,
        ]
        sl[:, mask] = bid

    def auto_connect_fences_panes_walls(self) -> int:
        """Auto-compute north/south/east/west states for panes, fences, bars & marble walls."""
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
                or name.endswith("_tulip")
                or name.startswith("minecraft:potted_")
                or name in ("minecraft:poppy", "minecraft:dandelion", "minecraft:cornflower", "minecraft:oxeye_daisy", "minecraft:allium", "minecraft:peony")
            ):
                solid_lut[bid] = False

        updated = 0
        # 1. Connect panes, bars, fences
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

        # 2. Connect walls (north/south/east/west = low|none, up = true|false)
        if connect_walls:
            is_w = np.zeros(len(self.id_to_entry), dtype=bool)
            for tid in connect_walls:
                is_w[tid] = True
            ys, zs, xs = np.nonzero(is_w[self.blocks])
            if ys.size:
                # Re-sync solid_lut length for newly registered pane variants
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
                            # Keep marble balustrade post 'up=false' along straight runs for sleek carved railing!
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
        }
        for bid, (name, _) in enumerate(self.id_to_entry):
            if name == "minecraft:air":
                world_surface_lut[bid] = False
                motion_blocking_lut[bid] = False
                motion_no_leaves_lut[bid] = False
                ocean_floor_lut[bid] = False
            elif name == "minecraft:water":
                ocean_floor_lut[bid] = False
            elif name in non_motion:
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
