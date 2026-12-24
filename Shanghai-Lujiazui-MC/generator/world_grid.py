"""
High-performance NumPy 3D Block Grid & Architectural Primitives for Minecraft 1.20.4.

Stores a bounded 3D region (X in [min_x, max_x), Z in [min_z, max_z), Y in [-64, max_y))
in compact uint16 block-state IDs, supports vectorized geometric operations,
automatic glass-pane/iron-bars/wall neighbor connectivity, biome painting,
and fast export to Anvil .mca files.
"""

from __future__ import annotations

import math
import os
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np

from anvil import (
    MIN_Y,
    build_chunk_nbt,
    make_palette_entry,
    write_region_file,
)


def parse_block_spec(spec: str) -> Tuple[str, Optional[Dict[str, str]]]:
    """
    Parse a block spec like 'minecraft:oak_leaves[persistent=true]'
    or shorthand 'smooth_quartz' into ('minecraft:...', props_dict_or_None).
    """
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
    """
    Vectorized Minecraft world canvas.
    Internal array layout: blocks[y_idx, z_idx, x_idx] (YZX order matches Anvil chunks!).
    """

    def __init__(
        self,
        min_x: int = -320,
        max_x: int = 320,
        min_z: int = -320,
        max_z: int = 320,
        max_y: int = 304,
    ):
        assert min_x % 16 == 0 and max_x % 16 == 0
        assert min_z % 16 == 0 and max_z % 16 == 0
        self.min_x = min_x
        self.max_x = max_x
        self.min_z = min_z
        self.max_z = max_z
        self.min_y = MIN_Y  # -64
        self.max_y = max_y  # exclusive, <= 320
        self.sx = max_x - min_x
        self.sz = max_z - min_z
        self.sy = max_y - self.min_y

        # uint16 grid: 368 * 640 * 640 * 2 bytes ≈ 301 MB
        self.blocks = np.zeros((self.sy, self.sz, self.sx), dtype=np.uint16)

        # 4x4 biome grid: shape (sz // 4, sx // 4)
        self.biomes = np.zeros((self.sz // 4, self.sx // 4), dtype=np.uint8)
        self.biome_to_id: Dict[str, int] = {}
        self.biome_names: List[str] = []
        self.bid("minecraft:plains")

        # Block state registry (ID 0 is ALWAYS minecraft:air)
        self.spec_to_id: Dict[str, int] = {}
        self.id_to_entry: List[Tuple[str, Optional[Dict[str, str]]]] = []
        self.b("minecraft:air")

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
        """Register (if needed) and return uint16 block ID with complete canonical vanilla properties."""
        name, props = parse_block_spec(spec)
        # Ensure 100% complete vanilla properties so 1.20.4 -> 26.4.1 DataFixerUpper upgrades with zero warnings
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
        elif name.endswith("_log") or name == "minecraft:quartz_pillar":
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
        elif name in ("minecraft:lantern", "minecraft:soul_lantern"):
            props = dict(props or {})
            props.setdefault("hanging", "false")
            props.setdefault("waterlogged", "false")
        elif name.endswith("_wall"):
            props = dict(props or {})
            props.setdefault("east", "none")
            props.setdefault("north", "none")
            props.setdefault("south", "none")
            props.setdefault("west", "none")
            props.setdefault("up", "true")
            props.setdefault("waterlogged", "false")
        elif name == "minecraft:end_rod":
            props = dict(props or {})
            props.setdefault("facing", "up")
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

    # ---------------- Coordinate helpers ----------------

    def in_bounds(self, x: int, y: int, z: int) -> bool:
        return (
            self.min_x <= x < self.max_x
            and self.min_y <= y < self.max_y
            and self.min_z <= z < self.max_z
        )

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
        """Fill inclusive box [x0..x1], [y0..y1], [z0..z1]."""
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
        """Build walls on perimeter of [x0..x1, y0..y1, z0..z1] with optional floor & roof."""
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
        """Vectorized solid or hollow vertical cylinder."""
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

    def draw_sphere(
        self,
        cx: float,
        cy: float,
        cz: float,
        radius: float,
        blk: int | str,
        hollow: bool = False,
        shell_thickness: float = 1.6,
        y_scale: float = 1.0,
    ) -> None:
        """Vectorized solid or hollow sphere / ellipsoid."""
        bid = blk if isinstance(blk, int) else self.b(blk)
        ry = radius * y_scale
        x0 = max(self.min_x, int(math.floor(cx - radius - 1)))
        x1 = min(self.max_x - 1, int(math.ceil(cx + radius + 1)))
        y0 = max(self.min_y, int(math.floor(cy - ry - 1)))
        y1 = min(self.max_y - 1, int(math.ceil(cy + ry + 1)))
        z0 = max(self.min_z, int(math.floor(cz - radius - 1)))
        z1 = min(self.max_z - 1, int(math.ceil(cz + radius + 1)))
        if x0 > x1 or y0 > y1 or z0 > z1:
            return
        xs = np.arange(x0, x1 + 1, dtype=np.float32) - cx
        ys = (np.arange(y0, y1 + 1, dtype=np.float32) - cy) / max(y_scale, 1e-4)
        zs = np.arange(z0, z1 + 1, dtype=np.float32) - cz
        d2 = ys[:, None, None] ** 2 + zs[None, :, None] ** 2 + xs[None, None, :] ** 2
        mask = d2 <= (radius + 0.35) ** 2
        if hollow:
            ri = max(0.0, radius - shell_thickness)
            mask &= d2 >= ri ** 2
        sl = self.blocks[
            y0 - self.min_y : y1 - self.min_y + 1,
            z0 - self.min_z : z1 - self.min_z + 1,
            x0 - self.min_x : x1 - self.min_x + 1,
        ]
        sl[mask] = bid

    def draw_tube(
        self,
        p0: Tuple[float, float, float],
        p1: Tuple[float, float, float],
        r0: float,
        r1: float,
        blk: int | str,
        hollow: bool = False,
    ) -> None:
        """Draw a 3D cylindrical/tapered strut from p0 to p1 (great for Oriental Pearl tripod legs!)."""
        bid = blk if isinstance(blk, int) else self.b(blk)
        x0, y0, z0 = p0
        x1, y1, z1 = p1
        dx, dy, dz = x1 - x0, y1 - y0, z1 - z0
        length = math.sqrt(dx * dx + dy * dy + dz * dz)
        steps = max(1, int(math.ceil(length * 1.8)))
        for i in range(steps + 1):
            t = i / steps
            px = x0 + dx * t
            py = y0 + dy * t
            pz = z0 + dz * t
            r = r0 + (r1 - r0) * t
            ir = int(math.ceil(r + 0.5))
            r2 = (r + 0.25) ** 2
            ri2 = max(0.0, r - 1.35) ** 2 if hollow else -1.0
            cx, cy, cz = int(round(px)), int(round(py)), int(round(pz))
            for oy in range(-ir, ir + 1):
                for oz in range(-ir, ir + 1):
                    for ox in range(-ir, ir + 1):
                        d2 = (cx + ox - px) ** 2 + (cy + oy - py) ** 2 + (cz + oz - pz) ** 2
                        if ri2 <= d2 <= r2:
                            self.set_block(cx + ox, cy + oy, cz + oz, bid)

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
        """Vectorized thick 2D line segment at height [y..y_top]."""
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

    def auto_connect_panes_and_bars(self) -> int:
        """
        Post-processing pass: compute north/south/east/west connection states for
        all glass panes, iron bars, and fences so railings connect seamlessly in 1.20.4.
        Returns number of updated blocks.
        """
        connectable_names = set()
        non_solid_names = {
            "minecraft:air",
            "minecraft:water",
            "minecraft:light",
            "minecraft:short_grass",
            "minecraft:poppy",
            "minecraft:dandelion",
            "minecraft:azure_bluet",
            "minecraft:cornflower",
            "minecraft:oxeye_daisy",
            "minecraft:pink_tulip",
            "minecraft:white_tulip",
            "minecraft:red_tulip",
            "minecraft:allium",
            "minecraft:lily_pad",
            "minecraft:lantern",
            "minecraft:soul_lantern",
            "minecraft:end_rod",
            "minecraft:chain",
            "minecraft:lightning_rod",
            "minecraft:carpet",
            "minecraft:oak_leaves",
            "minecraft:birch_leaves",
            "minecraft:spruce_leaves",
            "minecraft:cherry_leaves",
            "minecraft:azalea_leaves",
            "minecraft:flowering_azalea_leaves",
        }
        target_ids: Dict[int, str] = {}
        solid_lut = np.ones(len(self.id_to_entry), dtype=bool)
        for bid, (name, props) in enumerate(self.id_to_entry):
            if (
                name.endswith("_glass_pane")
                or name == "minecraft:glass_pane"
                or name == "minecraft:iron_bars"
                or name.endswith("_fence")
            ):
                connectable_names.add(name)
                if not props:  # only rewrite un-connected base panes/bars
                    target_ids[bid] = name
            if (
                name in non_solid_names
                or name.endswith("_carpet")
                or name.endswith("_slab")
                or name.endswith("_stairs")
                or name.endswith("_trapdoor")
                or name.endswith("_tulip")
                or name.endswith("_banner")
            ):
                solid_lut[bid] = False

        if not target_ids:
            return 0

        # Ensure connectable blocks also connect to each other
        for bid, (name, _) in enumerate(self.id_to_entry):
            if name in connectable_names:
                solid_lut[bid] = True

        updated = 0
        # Find coordinates of all target panes/bars
        is_target = np.zeros(len(self.id_to_entry), dtype=bool)
        for tid in target_ids:
            is_target[tid] = True

        ys, zs, xs = np.nonzero(is_target[self.blocks])
        if ys.size == 0:
            return 0

        # Compute directional neighbor solidity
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
        orig_ids = self.blocks[ys, zs, xs]

        # Register 16 variants lazily per target block name
        variant_cache: Dict[Tuple[int, int], int] = {}
        for tid, name in target_ids.items():
            for mask_val in range(16):
                props = {
                    "north": "true" if (mask_val & 1) else "false",
                    "south": "true" if (mask_val & 2) else "false",
                    "west": "true" if (mask_val & 4) else "false",
                    "east": "true" if (mask_val & 8) else "false",
                    "waterlogged": "false",
                }
                variant_cache[(tid, mask_val)] = self.b(canonical_spec(name, props))

        # Apply vectorized per (tid, mask_val)
        for tid in target_ids:
            tid_mask = orig_ids == tid
            if not np.any(tid_mask):
                continue
            for mask_val in range(16):
                sub = tid_mask & (bits == mask_val)
                if np.any(sub):
                    self.blocks[ys[sub], zs[sub], xs[sub]] = variant_cache[(tid, mask_val)]
                    updated += int(np.sum(sub))
        return updated

    # ---------------- Export to Minecraft 1.20.4 Anvil ----------------

    def export_anvil(self, region_dir: str) -> Dict[str, int]:
        """Export the entire grid into Anvil .mca region files."""
        os.makedirs(region_dir, exist_ok=True)
        n_states = len(self.id_to_entry)
        palette_entries = [make_palette_entry(name, props) for name, props in self.id_to_entry]

        # Build Heightmap lookup tables
        world_surface_lut = np.ones(n_states, dtype=bool)
        motion_blocking_lut = np.ones(n_states, dtype=bool)
        motion_no_leaves_lut = np.ones(n_states, dtype=bool)
        ocean_floor_lut = np.ones(n_states, dtype=bool)

        non_motion = {
            "minecraft:air",
            "minecraft:light",
            "minecraft:short_grass",
            "minecraft:poppy",
            "minecraft:dandelion",
            "minecraft:azure_bluet",
            "minecraft:cornflower",
            "minecraft:oxeye_daisy",
            "minecraft:pink_tulip",
            "minecraft:white_tulip",
            "minecraft:red_tulip",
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

        # Group chunks by region (rx, rz)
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
