"""
Minecraft Java Edition 1.20.4 (DataVersion 3700) Anvil (.mca) & level.dat Writer/Reader.

Features:
- Vectorized NumPy bit-packing (non-spanning 64-bit longs, >=4 bits for blocks,
  >=1 bit for 4x4x4 biomes, 9 bits for 16x16 heightmaps).
- Full 1.20.4 chunk schema (Status="minecraft:full", isLightOn=0 for clean vanilla
  lighting pass on first load, yPos=-4, 24 vertical sections -4..19).
- Complete level.dat with flat Overworld matching ground level Y=-40, standard
  Nether & End generators, Creative mode, Peaceful difficulty, and scenic spawn.
- Strict Anvil .mca reader for round-trip verification and visual rendering.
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
    TAG_STRING,
    Byte,
    Compound,
    Double,
    Float,
    Int,
    ListTag,
    Long,
    LongArray,
    String,
    dump_gzip,
    dumps,
    loads,
)

DATA_VERSION = 3700  # Minecraft Java Edition 1.20.4
MIN_Y = -64
MAX_Y = 319
WORLD_HEIGHT = 384
NUM_SECTIONS = 24
MIN_SECTION_Y = -4


def pack_non_spanning(indices: np.ndarray, bits: int) -> np.ndarray:
    """
    Pack an array of unsigned integers into 64-bit signed longs (int64)
    using Minecraft 1.16+ non-spanning bit-packing (LSB-first within each long).
    """
    arr = np.asarray(indices, dtype=np.uint64).ravel()
    per_long = 64 // bits
    n = arr.size
    n_longs = (n + per_long - 1) // per_long
    padded = np.zeros(n_longs * per_long, dtype=np.uint64)
    padded[:n] = arr
    mat = padded.reshape(n_longs, per_long)
    shifts = (np.arange(per_long, dtype=np.uint64) * np.uint64(bits))
    packed = np.bitwise_or.reduce(mat << shifts, axis=1)
    return packed.view(np.int64)


def unpack_non_spanning(longs: np.ndarray, bits: int, count: int) -> np.ndarray:
    """Inverse of pack_non_spanning for verification and rendering."""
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


def compute_heightmap_longs(
    chunk_blocks: np.ndarray,
    mask_lut: np.ndarray,
) -> np.ndarray:
    """
    Compute a 16x16 Minecraft 1.20.4 heightmap from chunk_blocks of shape (H, 16, 16) [Y, Z, X].
    mask_lut[block_id] == True means this block counts for the heightmap.
    Returns 37 int64 longs (9 bits per entry, index = z*16 + x).
    """
    # chunk_blocks is (H, 16, 16) indexed from MIN_Y upward
    present = mask_lut[chunk_blocks]  # (H, 16, 16) bool
    # Reverse along Y axis to find highest True index
    rev = present[::-1, :, :]
    has_any = rev.any(axis=0)  # (16, 16)
    first_from_top = np.argmax(rev, axis=0)  # 0 means top block (H-1)
    h = chunk_blocks.shape[0]
    # Minecraft heightmap value = (highest_y - MIN_Y) + 1 = (h - 1 - first_from_top) + 1 = h - first_from_top
    heights = np.where(has_any, h - first_from_top, 0).astype(np.uint64)
    # Flattened in z*16 + x order (which is C-order for shape (16, 16) [Z, X])
    return pack_non_spanning(heights.ravel(), 9)


def build_chunk_nbt(
    cx: int,
    cz: int,
    chunk_blocks: np.ndarray,  # shape (H, 16, 16) uint16, Y starts at MIN_Y
    chunk_biomes: np.ndarray,  # shape (4, 4) uint8 [bz, bx] (extended vertically)
    palette_entries: List[Compound],
    biome_names: List[str],
    world_surface_lut: np.ndarray,
    motion_blocking_lut: np.ndarray,
    motion_no_leaves_lut: np.ndarray,
    ocean_floor_lut: np.ndarray,
) -> bytes:
    """Build raw NBT bytes for a single 1.20.4 chunk."""
    h = chunk_blocks.shape[0]
    sections: List[Compound] = []

    # Prepare biome container (same 4x4 biome column across Y in each section)
    b_flat_16 = chunk_biomes.ravel()  # 16 entries (bz*4 + bx)
    b_flat_64 = np.tile(b_flat_16, 4)  # 64 entries (by*16 + bz*4 + bx)
    b_uniq, b_inv = np.unique(b_flat_64, return_inverse=True)
    b_pal = ListTag(TAG_STRING, [String(biome_names[int(idx)]) for idx in b_uniq])
    if len(b_uniq) == 1:
        biomes_compound = Compound({"palette": b_pal})
    else:
        b_bits = max(1, (len(b_uniq) - 1).bit_length())
        b_longs = pack_non_spanning(b_inv, b_bits)
        biomes_compound = Compound({"palette": b_pal, "data": LongArray(b_longs)})

    air_entry = palette_entries[0]

    for s_idx in range(NUM_SECTIONS):
        sy = MIN_SECTION_Y + s_idx
        y0 = s_idx * 16
        y1 = y0 + 16
        if y0 >= h:
            # Pure air section above stored grid
            bs_compound = Compound({"palette": ListTag(TAG_COMPOUND, [air_entry])})
        else:
            sub = chunk_blocks[y0:min(y1, h), :, :]
            if sub.shape[0] < 16:
                padded = np.zeros((16, 16, 16), dtype=np.uint16)
                padded[:sub.shape[0]] = sub
                sub = padded
            # YZX C-order -> index = y*256 + z*16 + x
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
                packed = pack_non_spanning(inv, bits)
                bs_compound = Compound(
                    {
                        "palette": ListTag(TAG_COMPOUND, pal_list),
                        "data": LongArray(packed),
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
            "WORLD_SURFACE": LongArray(compute_heightmap_longs(chunk_blocks, world_surface_lut)),
            "MOTION_BLOCKING": LongArray(compute_heightmap_longs(chunk_blocks, motion_blocking_lut)),
            "MOTION_BLOCKING_NO_LEAVES": LongArray(
                compute_heightmap_longs(chunk_blocks, motion_no_leaves_lut)
            ),
            "OCEAN_FLOOR": LongArray(compute_heightmap_longs(chunk_blocks, ocean_floor_lut)),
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
            "structures": Compound(
                {
                    "References": Compound({}),
                    "starts": Compound({}),
                }
            ),
        }
    )
    return dumps(chunk_root, root_name="")


def write_region_file(path: str, chunks: Dict[Tuple[int, int], bytes]) -> int:
    """
    Write an Anvil .mca region file from a dict of {(local_x, local_z): raw_nbt_bytes}.
    Returns total written bytes.
    """
    locations = bytearray(4096)
    timestamps = bytearray(4096)
    body = bytearray()
    now = int(time.time())
    sector_offset = 2  # first 2 sectors are headers

    for (lx, lz), raw_nbt in sorted(chunks.items()):
        compressed = zlib.compress(raw_nbt, level=6)
        payload_len = len(compressed) + 1  # +1 for compression type byte (2 = zlib)
        entry_len = 4 + payload_len
        sector_count = (entry_len + 4095) // 4096
        if sector_count > 255:
            raise ValueError(f"Chunk ({lx},{lz}) exceeds 255 sectors ({sector_count})")
        pad_len = sector_count * 4096 - entry_len

        slot = lx + lz * 32
        loc_val = (sector_offset << 8) | sector_count
        struct.pack_into(">I", locations, slot * 4, loc_val)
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
    """Read and decode all chunks in an Anvil .mca file for verification/rendering."""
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
        lx = slot & 31
        lz = slot >> 5
        out[(lx, lz)] = chunk_dict
    return out


def write_level_dat(
    world_dir: str,
    level_name: str,
    spawn_x: int,
    spawn_y: int,
    spawn_z: int,
    spawn_angle: float = -90.0,
    day_time: int = 2200,
) -> str:
    """
    Generate a 100% Minecraft Java 1.20.4-compliant level.dat.
    Overworld uses flat generator matching ground height Y=-40
    (bedrock 1 + deepslate 11 + stone 10 + dirt 2 + grass_block 1 = 25 layers -> -64..-40).
    """
    now_ms = int(time.time() * 1000)

    flat_layers = ListTag(
        TAG_COMPOUND,
        [
            Compound({"block": String("minecraft:bedrock"), "height": Int(1)}),
            Compound({"block": String("minecraft:deepslate"), "height": Int(11)}),
            Compound({"block": String("minecraft:stone"), "height": Int(10)}),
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
            "GameType": Int(1),  # Creative
            "allowCommands": Byte(1),
            "Difficulty": Byte(0),  # Peaceful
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
                    "seed": Long(202405201204),
                    "dimensions": dimensions,
                }
            ),
        }
    )

    os.makedirs(world_dir, exist_ok=True)
    out_path = os.path.join(world_dir, "level.dat")
    dump_gzip(Compound({"Data": data_compound}), out_path, root_name="")
    return out_path
