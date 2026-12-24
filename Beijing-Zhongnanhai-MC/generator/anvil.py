"""
High-Speed Minecraft Java Anvil (.mca) & level.dat Writer/Reader
(100% compliant DataVersion 3700 -> seamless native Upgrade-and-Play in Java 26.4.1!).

Optimized for large 1:1 horizontal footprints (e.g. 896x1216 = 4,256 chunks):
- Stores active vertical band [grid_min_y, grid_max_y) = [-16, +64) in RAM
- Automatically emits precomputed static bedrock/deepslate sections below -16
  and pure-air sections above +64 (matching flat generator ground Y = 0!).
"""

from __future__ import annotations

import os
import struct
import time
import zlib
from typing import Dict, List, Optional, Tuple

import numpy as np

from nbt import (
    TAG_COMPOUND,
    TAG_DOUBLE,
    TAG_FLOAT,
    TAG_STRING,
    Byte,
    Compound,
    Double,
    Float,
    Int,
    IntArray,
    ListTag,
    Long,
    LongArray,
    String,
    dump_gzip,
    dumps,
    loads,
)

DATA_VERSION = 3700
WORLD_MIN_Y = -64
NUM_SECTIONS = 24
MIN_SECTION_Y = -4


def pack_non_spanning(indices: np.ndarray, bits: int) -> np.ndarray:
    arr = np.asarray(indices, dtype=np.uint64).ravel()
    per_long = 64 // bits
    n = arr.size
    n_longs = (n + per_long - 1) // per_long
    padded = np.zeros(n_longs * per_long, dtype=np.uint64)
    padded[:n] = arr
    mat = padded.reshape(n_longs, per_long)
    shifts = np.arange(per_long, dtype=np.uint64) * np.uint64(bits)
    packed = np.bitwise_or.reduce(mat << shifts, axis=1)
    return packed.view(np.int64)


def unpack_non_spanning(longs: np.ndarray, bits: int, count: int) -> np.ndarray:
    arr = np.asarray(longs, dtype=np.int64).view(np.uint64)
    per_long = 64 // bits
    mask = np.uint64((1 << bits) - 1)
    shifts = np.arange(per_long, dtype=np.uint64) * np.uint64(bits)
    mat = (arr[:, None] >> shifts[None, :]) & mask
    return mat.ravel()[:count].astype(np.int32)


def make_palette_entry(name: str, props: Optional[Dict[str, str]]) -> Compound:
    tags = {"Name": String(name)}
    if props:
        tags["Properties"] = Compound({k: String(v) for k, v in sorted(props.items())})
    return Compound(tags)


# Prebuilt static bedrock + deepslate section (Y = -4, covering -64..-49)
_BEDROCK_INDICES = np.ones(4096, dtype=np.uint64)
_BEDROCK_INDICES[:256] = 0  # y_local == 0 -> Y == -64 is bedrock, y_local 1..15 is deepslate
_BEDROCK_PACKED = pack_non_spanning(_BEDROCK_INDICES, 4)
_STATIC_BEDROCK_BS = Compound(
    {
        "palette": ListTag(
            TAG_COMPOUND,
            [
                make_palette_entry("minecraft:bedrock", None),
                make_palette_entry("minecraft:deepslate", None),
            ],
        ),
        "data": LongArray(_BEDROCK_PACKED),
    }
)
_STATIC_DEEPSLATE_BS = Compound(
    {"palette": ListTag(TAG_COMPOUND, [make_palette_entry("minecraft:deepslate", None)])}
)
_STATIC_AIR_BS = Compound(
    {"palette": ListTag(TAG_COMPOUND, [make_palette_entry("minecraft:air", None)])}
)


def compute_heightmap_longs(
    chunk_blocks: np.ndarray,
    grid_min_y: int,
    mask_lut: np.ndarray,
) -> np.ndarray:
    """
    Compute 16x16 Minecraft heightmap for chunk_blocks covering [grid_min_y, grid_max_y).
    Below grid_min_y is guaranteed solid deepslate down to bedrock at -64.
    """
    present = mask_lut[chunk_blocks]  # (H, 16, 16)
    rev = present[::-1, :, :]
    has_any = rev.any(axis=0)
    first_from_top = np.argmax(rev, axis=0)
    h = chunk_blocks.shape[0]
    base_offset = grid_min_y - WORLD_MIN_Y  # e.g. -16 - (-64) = 48
    # If present inside active grid: highest_y - (-64) + 1 = base_offset + (h - first_from_top)
    # Otherwise fallback to top of deepslate (grid_min_y - 1) -> base_offset
    heights = np.where(has_any, base_offset + (h - first_from_top), base_offset).astype(np.uint64)
    return pack_non_spanning(heights.ravel(), 9)


def build_chunk_nbt(
    cx: int,
    cz: int,
    chunk_blocks: np.ndarray,  # shape (H, 16, 16) uint16 covering [grid_min_y, grid_max_y)
    grid_min_y: int,
    chunk_biomes: np.ndarray,  # shape (4, 4) uint8
    palette_entries: List[Compound],
    biome_names: List[str],
    world_surface_lut: np.ndarray,
    motion_blocking_lut: np.ndarray,
    motion_no_leaves_lut: np.ndarray,
    ocean_floor_lut: np.ndarray,
) -> bytes:
    """Build raw NBT bytes for a single chunk."""
    h = chunk_blocks.shape[0]
    grid_max_y = grid_min_y + h

    # Biome container (uniform vertically)
    b_flat_16 = chunk_biomes.ravel()
    if np.all(b_flat_16 == b_flat_16[0]):
        biomes_compound = Compound(
            {"palette": ListTag(TAG_STRING, [String(biome_names[int(b_flat_16[0])])])}
        )
    else:
        b_flat_64 = np.tile(b_flat_16, 4)
        b_uniq, b_inv = np.unique(b_flat_64, return_inverse=True)
        b_pal = ListTag(TAG_STRING, [String(biome_names[int(idx)]) for idx in b_uniq])
        b_bits = max(1, (len(b_uniq) - 1).bit_length())
        biomes_compound = Compound({"palette": b_pal, "data": LongArray(pack_non_spanning(b_inv, b_bits))})

    sections: List[Compound] = []
    for s_idx in range(NUM_SECTIONS):
        sy = MIN_SECTION_Y + s_idx
        sec_y0 = sy * 16
        sec_y1 = sec_y0 + 16

        if sy == -4 and sec_y1 <= grid_min_y:
            bs_compound = _STATIC_BEDROCK_BS
        elif sec_y1 <= grid_min_y:
            bs_compound = _STATIC_DEEPSLATE_BS
        elif sec_y0 >= grid_max_y:
            bs_compound = _STATIC_AIR_BS
        else:
            ly0 = sec_y0 - grid_min_y
            ly1 = sec_y1 - grid_min_y
            sub = chunk_blocks[ly0:ly1, :, :]
            flat = sub.ravel()
            first = flat[0]
            if np.all(flat == first):
                bs_compound = Compound(
                    {"palette": ListTag(TAG_COMPOUND, [palette_entries[int(first)]])}
                )
            else:
                uniq, inv = np.unique(flat, return_inverse=True)
                pal_list = [palette_entries[int(bid)] for bid in uniq]
                bits = max(4, (len(uniq) - 1).bit_length())
                bs_compound = Compound(
                    {
                        "palette": ListTag(TAG_COMPOUND, pal_list),
                        "data": LongArray(pack_non_spanning(inv, bits)),
                    }
                )

        sections.append(
            Compound(
                {
                    "Y": Byte(sy),
                    "block_states": bs_compound,
                    "biomes": biomes_compound,
                }
            )
        )

    heightmaps = Compound(
        {
            "WORLD_SURFACE": LongArray(compute_heightmap_longs(chunk_blocks, grid_min_y, world_surface_lut)),
            "MOTION_BLOCKING": LongArray(compute_heightmap_longs(chunk_blocks, grid_min_y, motion_blocking_lut)),
            "MOTION_BLOCKING_NO_LEAVES": LongArray(
                compute_heightmap_longs(chunk_blocks, grid_min_y, motion_no_leaves_lut)
            ),
            "OCEAN_FLOOR": LongArray(compute_heightmap_longs(chunk_blocks, grid_min_y, ocean_floor_lut)),
        }
    )

    chunk_root = Compound(
        {
            "DataVersion": Int(DATA_VERSION),
            "xPos": Int(cx),
            "yPos": Int(MIN_SECTION_Y),
            "zPos": Int(cz),
            "Status": String("minecraft:full"),
            "LastUpdate": Long(0),
            "InhabitedTime": Long(0),
            "isLightOn": Byte(0),
            "Heightmaps": heightmaps,
            "sections": ListTag(TAG_COMPOUND, sections),
            "block_entities": ListTag(TAG_COMPOUND, []),
            "block_ticks": ListTag(TAG_COMPOUND, []),
            "fluid_ticks": ListTag(TAG_COMPOUND, []),
            "structures": Compound({"References": Compound({}), "starts": Compound({})}),
        }
    )
    return dumps(chunk_root, root_name="")


def build_text_display_nbt(
    entity_index: int,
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
) -> Compound:
    """Build a 100% vanilla 1.20.4 -> 26.4.1 minecraft:text_display entity Compound."""
    import json

    text_json = json.dumps({"text": text, "color": color, "bold": bold}, ensure_ascii=False)
    # Deterministic unique 128-bit UUID as 4 signed int32s
    u0 = 0x5A4E4801  # 'ZNH\x01'
    u1 = 0x20261224
    u2 = (entity_index * 2654435761) & 0x7FFFFFFF
    u3 = (entity_index + 100001) & 0x7FFFFFFF

    return Compound(
        {
            "id": String("minecraft:text_display"),
            "UUID": IntArray([u0, u1, u2, u3]),
            "Pos": ListTag(TAG_DOUBLE, [Double(float(x)), Double(float(y)), Double(float(z))]),
            "Motion": ListTag(TAG_DOUBLE, [Double(0.0), Double(0.0), Double(0.0)]),
            "Rotation": ListTag(TAG_FLOAT, [Float(float(yaw)), Float(0.0)]),
            "text": String(text_json),
            "line_width": Int(line_width),
            "background": Int(background),
            "text_opacity": Byte(-1),
            "alignment": String("center"),
            "billboard": String("fixed"),
            "shadow": Byte(1 if shadow else 0),
            "see_through": Byte(0),
            "default_background": Byte(0),
            "view_range": Float(float(view_range)),
            "brightness": Compound({"block": Int(15), "sky": Int(15)}),
            "transformation": Compound(
                {
                    "translation": ListTag(TAG_FLOAT, [Float(0.0), Float(0.0), Float(0.0)]),
                    "left_rotation": ListTag(TAG_FLOAT, [Float(0.0), Float(0.0), Float(0.0), Float(1.0)]),
                    "scale": ListTag(TAG_FLOAT, [Float(float(scale_x)), Float(float(scale_y)), Float(1.0)]),
                    "right_rotation": ListTag(TAG_FLOAT, [Float(0.0), Float(0.0), Float(0.0), Float(1.0)]),
                }
            ),
        }
    )


def export_entities_anvil(entities_dir: str, entity_specs: List[dict]) -> Dict[str, int]:
    """
    Export all display entities into standard Minecraft Java 1.20.4 entities/r.<rx>.<rz>.mca files
    (automatically migrated by Minecraft 26.4.1 Upgrade-and-Play into dimensions/minecraft/overworld/entities/).
    """
    os.makedirs(entities_dir, exist_ok=True)
    # Group entities by chunk (cx, cz)
    by_chunk: Dict[Tuple[int, int], List[Compound]] = {}
    for idx, sp in enumerate(entity_specs):
        cx = int(np.floor(sp["x"])) >> 4
        cz = int(np.floor(sp["z"])) >> 4
        ent = build_text_display_nbt(entity_index=idx + 1, **sp)
        by_chunk.setdefault((cx, cz), []).append(ent)

    by_region: Dict[Tuple[int, int], Dict[Tuple[int, int], bytes]] = {}
    for (cx, cz), ents in by_chunk.items():
        rx, rz = cx >> 5, cz >> 5
        lx, lz = cx & 31, cz & 31
        chunk_root = Compound(
            {
                "DataVersion": Int(DATA_VERSION),
                "Position": IntArray([cx, cz]),
                "Entities": ListTag(TAG_COMPOUND, ents),
            }
        )
        by_region.setdefault((rx, rz), {})[(lx, lz)] = dumps(chunk_root, root_name="")

    stats = {"total_entities": len(entity_specs), "entity_chunks": len(by_chunk), "total_bytes": 0}
    for (rx, rz), rchunks in sorted(by_region.items()):
        fname = f"r.{rx}.{rz}.mca"
        nbytes = write_region_file(os.path.join(entities_dir, fname), rchunks)
        stats[fname] = nbytes
        stats["total_bytes"] += nbytes
    return stats


def write_region_file(path: str, chunks: Dict[Tuple[int, int], bytes]) -> int:
    locations = bytearray(4096)
    timestamps = bytearray(4096)
    body = bytearray()
    now = int(time.time())
    sector_offset = 2

    for (lx, lz), raw_nbt in sorted(chunks.items()):
        compressed = zlib.compress(raw_nbt, level=6)
        payload_len = len(compressed) + 1
        entry_len = 4 + payload_len
        sector_count = (entry_len + 4095) // 4096
        if sector_count > 255:
            raise ValueError(f"Chunk ({lx},{lz}) exceeds 255 sectors ({sector_count})")
        pad_len = sector_count * 4096 - entry_len

        slot = lx + lz * 32
        struct.pack_into(">I", locations, slot * 4, (sector_offset << 8) | sector_count)
        struct.pack_into(">I", timestamps, slot * 4, now)

        body.extend(struct.pack(">IB", payload_len, 2))
        body.extend(compressed)
        if pad_len:
            body.extend(b"\x00" * pad_len)
        sector_offset += sector_count

    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(locations)
        f.write(timestamps)
        f.write(body)
    return 8192 + len(body)


def read_region_chunks(path: str) -> Dict[Tuple[int, int], dict]:
    with open(path, "rb") as f:
        data = f.read()
    if len(data) < 8192:
        raise ValueError(f"Region file too small: {len(data)} bytes")
    out: Dict[Tuple[int, int], dict] = {}
    for slot in range(1024):
        loc = struct.unpack_from(">I", data, slot * 4)[0]
        if loc == 0:
            continue
        sec_off = loc >> 8
        sec_cnt = loc & 0xFF
        off = sec_off * 4096
        length, comp = struct.unpack_from(">IB", data, off)
        if comp != 2:
            raise ValueError(f"Unsupported compression {comp} at slot {slot}")
        comp_bytes = data[off + 5 : off + 4 + length]
        if len(comp_bytes) + 5 > sec_cnt * 4096:
            raise ValueError(f"Chunk overflows allocated sectors at slot {slot}")
        raw = zlib.decompress(comp_bytes)
        _, chunk_dict = loads(raw)
        out[(slot & 31, slot >> 5)] = chunk_dict
    return out


def write_level_dat(
    world_dir: str,
    level_name: str,
    spawn_x: int,
    spawn_y: int,
    spawn_z: int,
    spawn_angle: float = 180.0,
    day_time: int = 2400,
) -> str:
    """
    Generate level.dat matching ground surface Y = 0:
    bedrock(1: -64) + deepslate(52: -63..-12) + stone(9: -11..-3) + dirt(2: -2..-1) + grass_block(1: 0) = 65 layers.
    """
    now_ms = int(time.time() * 1000)

    flat_layers = ListTag(
        TAG_COMPOUND,
        [
            Compound({"block": String("minecraft:bedrock"), "height": Int(1)}),
            Compound({"block": String("minecraft:deepslate"), "height": Int(52)}),
            Compound({"block": String("minecraft:stone"), "height": Int(9)}),
            Compound({"block": String("minecraft:dirt"), "height": Int(2)}),
            Compound({"block": String("minecraft:grass_block"), "height": Int(1)}),
        ],
    )

    dimensions = Compound(
        {
            "minecraft:overworld": Compound(
                {
                    "type": String("minecraft:overworld"),
                    "generator": Compound(
                        {
                            "type": String("minecraft:flat"),
                            "settings": Compound(
                                {
                                    "biome": String("minecraft:plains"),
                                    "features": Byte(0),
                                    "lakes": Byte(0),
                                    "layers": flat_layers,
                                    "structure_overrides": ListTag(TAG_STRING, []),
                                }
                            ),
                        }
                    ),
                }
            ),
            "minecraft:the_nether": Compound(
                {
                    "type": String("minecraft:the_nether"),
                    "generator": Compound(
                        {
                            "type": String("minecraft:noise"),
                            "settings": String("minecraft:nether"),
                            "biome_source": Compound(
                                {
                                    "type": String("minecraft:multi_noise"),
                                    "preset": String("minecraft:nether"),
                                }
                            ),
                        }
                    ),
                }
            ),
            "minecraft:the_end": Compound(
                {
                    "type": String("minecraft:the_end"),
                    "generator": Compound(
                        {
                            "type": String("minecraft:noise"),
                            "settings": String("minecraft:end"),
                            "biome_source": Compound(
                                {
                                    "type": String("minecraft:the_end"),
                                }
                            ),
                        }
                    ),
                }
            ),
        }
    )

    gamerules = Compound(
        {
            "doDaylightCycle": String("true"),
            "doWeatherCycle": String("false"),
            "doMobSpawning": String("false"),
            "doFireTick": String("false"),
            "doPatrolSpawning": String("false"),
            "doTraderSpawning": String("false"),
            "doInsomnia": String("false"),
            "keepInventory": String("true"),
            "randomTickSpeed": String("0"),
            "spawnRadius": String("0"),
        }
    )

    data_compound = Compound(
        {
            "DataVersion": Int(DATA_VERSION),
            "version": Int(19133),
            "Version": Compound(
                {
                    "Id": Int(DATA_VERSION),
                    "Name": String("1.20.4"),
                    "Series": String("main"),
                    "Snapshot": Byte(0),
                }
            ),
            "LevelName": String(level_name),
            "GameType": Int(1),
            "allowCommands": Byte(1),
            "Difficulty": Byte(0),
            "DifficultyLocked": Byte(0),
            "hardcore": Byte(0),
            "initialized": Byte(1),
            "WasModded": Byte(0),
            "ServerBrands": ListTag(TAG_STRING, [String("vanilla")]),
            "Time": Long(day_time),
            "DayTime": Long(day_time),
            "LastPlayed": Long(now_ms),
            "SpawnX": Int(spawn_x),
            "SpawnY": Int(spawn_y),
            "SpawnZ": Int(spawn_z),
            "SpawnAngle": Float(spawn_angle),
            "raining": Byte(0),
            "rainTime": Int(1000000),
            "thundering": Byte(0),
            "thunderTime": Int(1000000),
            "clearWeatherTime": Int(1000000),
            "BorderCenterX": Double(0.0),
            "BorderCenterZ": Double(0.0),
            "BorderSize": Double(59999968.0),
            "BorderSafeZone": Double(5.0),
            "BorderWarningBlocks": Double(5.0),
            "BorderWarningTime": Double(15.0),
            "BorderDamagePerBlock": Double(0.2),
            "BorderSizeLerpTarget": Double(59999968.0),
            "BorderSizeLerpTime": Long(0),
            "DataPacks": Compound(
                {
                    "Enabled": ListTag(TAG_STRING, [String("vanilla")]),
                    "Disabled": ListTag(TAG_STRING, []),
                }
            ),
            "GameRules": gamerules,
            "WorldGenSettings": Compound(
                {
                    "bonus_chest": Byte(0),
                    "generate_features": Byte(0),
                    "seed": Long(194910012641),
                    "dimensions": dimensions,
                }
            ),
        }
    )

    os.makedirs(world_dir, exist_ok=True)
    out_path = os.path.join(world_dir, "level.dat")
    dump_gzip(Compound({"Data": data_compound}), out_path, root_name="")
    return out_path
