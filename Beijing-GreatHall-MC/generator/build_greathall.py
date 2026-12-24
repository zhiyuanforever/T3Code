"""
Master Builder for 1:1 Scale Beijing Great Hall of the People (北京人民大会堂 1:1 完美复刻)
Minecraft Java World Save (Adapted for Java 26.4.1 via native Upgrade-and-Play, and 1.20.4+).

True 1:1 Real-World Scale (1 block = 1 meter):
- Building Dimensions: 336m (N-S) x 206m (E-W) x 46.5m (Height)
- World Footprint:     432m (E-W) x 512m (N-S) = 27 x 32 = 864 chunks
- Complete Exterior & Interior Replication:
  * 5m Sumi-Pedestal Granite Plinth + Underground Utility Basement
  * 134 Perimeter Columns (including 12 East 25m Columns with 明间大、次间小 spacing)
  * 5 Golden Bronze East Portals + Giant National Emblem + Yellow-Green Glazed Tile Eaves
  * 10,000-Seat Grand Auditorium (Column-free Fan 3-Tier Seating, Presidium Stage, 10 Flags, 12m Star Dome & 500 Lights)
  * Central Hall (20 Marble Columns & 2F Mezzanine), 3F Golden Hall (Premier Press Conference)
  * North Hall, 62-Step White-Marble Grand Staircase, Welcome Hall (《江山如此多娇》 & Giant Carpet)
  * Grand State Banquet Hall (28 Gilded Columns, Round White-Linen Tables, Stage & Floral Crystal Dome)
  * South Courtyard Garden, State Reception Hall, Historic 118 Hall, NPC Standing Committee Hall
  * ALL 34 Provincial, Municipal, Autonomous Region & SAR Halls (Hong Kong, Macao, Taiwan & 31 Provinces)!
"""

from __future__ import annotations

import os
import shutil
import time
import zipfile

from anvil import write_level_dat
from interior_auditorium import build_grand_auditorium
from interior_grand_halls import build_central_and_golden_halls, build_north_welcome_and_banquet_halls
from interior_south_and_provinces import build_south_wing_and_all_34_provinces
from site_and_exterior import build_site_and_exterior
from world_grid import WorldGrid


def main() -> None:
    t0 = time.perf_counter()
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    world_name = "北京人民大会堂_GreatHall_1比1"
    world_dir = os.path.join(base_dir, world_name)
    zip_path = os.path.join(base_dir, f"{world_name}.zip")

    print("=" * 76)
    print("  Building 1:1 Scale Beijing Great Hall of the People (北京人民大会堂)")
    print("  Building:  336m (N-S) x 206m (E-W) x 46.5m (H) | True 1 block = 1 meter")
    print("  World:     432m x 512m (27 x 32 = 864 chunks) | Full Exterior + Interior")
    print("=" * 76)

    g = WorldGrid(min_x=-192, max_x=240, min_z=-256, max_z=256, min_y=-16, max_y=80)

    # Phase 1: Site, East Gate Plaza, Tiananmen West Road, Magnolia Lamps & 1:1 Exterior Shell
    build_site_and_exterior(g)

    # Phase 2: 10,000-Seat Grand Auditorium (万人大礼堂 — 3 Tiers, Presidium, 10 Flags, Red Star Dome!)
    build_grand_auditorium(g)

    # Phase 3: Central Hall, 3F Golden Hall, North Hall, 62-Step Marble Stair, Welcome Hall & Banquet Hall
    build_central_and_golden_halls(g)
    build_north_welcome_and_banquet_halls(g)

    # Phase 4: South Courtyard, State Reception Hall, Historic 118 Hall, Standing Committee & ALL 34 Provinces!
    build_south_wing_and_all_34_provinces(g)

    # Guarantee completely unobstructed spawn point on East Gate Ceremonial Plaza (148, 1, 0) facing WEST (90 deg)!
    g.fill(144, 2, -4, 152, 8, 4, "air")

    # Phase 5: Auto-connect all glass panes, fences, iron bars & marble balustrades
    t_conn = time.perf_counter()
    n_conn = g.auto_connect_fences_panes_walls()
    print(f"  [Post] Auto-connected {n_conn:,} balustrades / glass panes / iron bars in {time.perf_counter() - t_conn:.2f}s")
    print(f"  [Stats] Unique canonical vanilla 1.20.4 block states registered: {len(g.id_to_entry)}")
    print(f"  [Stats] Vanilla text_display hall plaques registered: {len(g.text_displays)}")
    non_air = int((g.blocks != 0).sum())
    print(f"  [Stats] Active non-air blocks (Y=-16..+79): {non_air:,}")

    # Phase 6: Export Anvil .mca regions, entities/*.mca & level.dat
    if os.path.exists(world_dir):
        shutil.rmtree(world_dir)
    os.makedirs(world_dir, exist_ok=True)

    # Spawn right on East Gate Ceremonial Plaza (148, 1, 0) facing WEST (90 deg)
    # straight at the 84m Granite Steps, 12 Towering Marble Columns, 5 Bronze Doors & Giant National Emblem!
    write_level_dat(
        world_dir=world_dir,
        level_name="北京人民大会堂 Great Hall 1:1",
        spawn_x=148,
        spawn_y=1,
        spawn_z=0,
        spawn_angle=90.0,
        day_time=2400,
    )

    t_exp = time.perf_counter()
    stats = g.export_anvil(os.path.join(world_dir, "region"))
    ent_stats = g.export_entities(os.path.join(world_dir, "entities"))
    print(f"  [Export] Exported {stats['total_chunks']} chunks in {time.perf_counter() - t_exp:.2f}s:")
    mca_count = sum(1 for k in stats if k.endswith(".mca"))
    print(f"           Region files: {mca_count} .mca files | Total size: {stats['total_bytes'] / (1024 * 1024):.2f} MB")
    print(f"           Entities: {ent_stats['total_entities']} text_display plaques across {ent_stats['entity_chunks']} chunks")

    # Phase 7: End-to-End .mca & Entities Verification + High-Res Exterior & Interior Cutaway Renders!
    from render_inspect import verify_and_render_world

    verify_and_render_world(world_dir, os.path.join(base_dir, "previews"))

    # Phase 8: Package into single ready-to-import .zip archive
    if os.path.exists(zip_path):
        os.remove(zip_path)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for root, _, files in os.walk(world_dir):
            for fn in sorted(files):
                full_p = os.path.join(root, fn)
                arc_p = os.path.relpath(full_p, base_dir)
                zf.write(full_p, arc_p)
    zip_mb = os.path.getsize(zip_path) / (1024 * 1024)
    print(f"  [Package] Created {zip_path} ({zip_mb:.2f} MB)")
    print(f"  [Done] Complete 1:1 Great Hall of the People pipeline finished in {time.perf_counter() - t0:.2f}s!")


if __name__ == "__main__":
    main()
