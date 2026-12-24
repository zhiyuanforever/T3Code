"""
Master Builder for Shanghai Lujiazui Minecraft World Save
(Compatible with Minecraft Java Edition 26.4.1 via native Upgrade-and-Play, and 1.20.4+).

Orchestrates:
1. Base geology, Huangpu River bend, Binjiang Promenade & The Bund heritage skyline
2. Huangpu River sightseeing cruise ships & ferry
3. Complete Lujiazui road network, Mingzhu Ring Overpass + 5 skybridges, traffic & Three-Piece Suite photo spot
4. Lujiazui Central Green (lake, sail pavilion, Chen Guichun historic courtyard, trees)
5. Underground Shanghai Metro Line 2 Lujiazui Station + parked 4-car train
6. Core 4 Mega-Landmarks (Shanghai Tower, SWFC, Oriental Pearl Tower, Jin Mao Tower)
7. 17 Waterfront & Financial District Landmarks (IFC + Apple Store, Aurora, Citigroup, Shangri-La,
   Super Brand Mall, Int'l Convention Center, Ocean Aquarium, Bank of China, Bank of Communications,
   Bank of Shanghai HQ, One Lujiazui, Mirae Asset, and 7 surrounding CBD towers)
8. Post-processing: auto-connected glass panes/iron bars/fences, Anvil .mca export, level.dat,
   custom 64x64 icon.png, and .zip packaging.
"""

from __future__ import annotations

import os
import shutil
import time
import zipfile

from anvil import write_level_dat
from landmarks_core import (
    build_jin_mao_tower,
    build_oriental_pearl_tower,
    build_shanghai_tower,
    build_swfc,
)
from landmarks_district import (
    build_aurora_and_citigroup,
    build_cbd_skyline_towers,
    build_convention_center_and_aquarium,
    build_ifc_complex,
    build_shangri_la_and_super_brand_mall,
)
from terrain_urban import (
    build_base_terrain_and_river,
    build_central_green,
    build_cruise_ships,
    build_lujiazui_metro_station,
    build_road_network_and_mingzhu_ring,
    build_urban_pocket_parks_and_greenery,
)
from world_grid import WorldGrid


def main() -> None:
    t0 = time.perf_counter()
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    world_name = "上海陆家嘴_Lujiazui"
    world_dir = os.path.join(base_dir, world_name)
    zip_path = os.path.join(base_dir, f"{world_name}.zip")

    print("=" * 68)
    print("  Building Shanghai Lujiazui (上海陆家嘴) Minecraft Java World")
    print("  Footprint: 640 x 640 blocks (40 x 40 = 1,600 chunks)")
    print("  Vertical:  Y = -64 .. +303 (Shanghai Tower reaches Y = +277!)")
    print("=" * 68)

    g = WorldGrid(min_x=-320, max_x=320, min_z=-320, max_z=320, max_y=304)

    # Phase 1: Terrain, Huangpu River, The Bund, Binjiang Promenade & Ships
    build_base_terrain_and_river(g)
    build_cruise_ships(g)

    # Phase 2: Roads, Mingzhu Ring Overpass + Skybridges, Central Green & Metro Station
    build_road_network_and_mingzhu_ring(g)
    build_central_green(g)
    build_lujiazui_metro_station(g)

    # Phase 3: Waterfront & District Landmarks
    build_ifc_complex(g)
    build_aurora_and_citigroup(g)
    build_shangri_la_and_super_brand_mall(g)
    build_convention_center_and_aquarium(g)
    build_cbd_skyline_towers(g)

    # Phase 4: The 4 Iconic Mega-Landmarks (built last so spires & plazas stay ultra-crisp)
    build_oriental_pearl_tower(g, cx=-68, cz=-88)
    build_jin_mao_tower(g, cx=125, cz=92)
    build_swfc(g, cx=205, cz=125)
    build_shanghai_tower(g, cx=122, cz=196)

    # Phase 4b: Lush Urban Pocket Parks, Boulevards & Bund Greenery
    build_urban_pocket_parks_and_greenery(g)

    # Ensure spawn viewing balcony (-155, -37, -26) stays completely unobstructed
    g.fill(-163, -37, -33, -147, -28, -19, "air")

    # Phase 5: Auto-connect all glass panes, iron bars, and fences
    t_conn = time.perf_counter()
    n_conn = g.auto_connect_panes_and_bars()
    print(f"  [Post] Auto-connected {n_conn:,} glass panes / iron bars / fences in {time.perf_counter() - t_conn:.2f}s")
    print(f"  [Stats] Unique 1.20.4/26.4.1 block states registered: {len(g.id_to_entry)}")
    non_air = int((g.blocks != 0).sum())
    print(f"  [Stats] Total non-air blocks placed: {non_air:,}")

    # Phase 6: Export Anvil .mca regions & level.dat
    if os.path.exists(world_dir):
        shutil.rmtree(world_dir)
    os.makedirs(world_dir, exist_ok=True)

    # Spawn right on the Binjiang Promenade Panoramic Viewing Balcony (-155, -37, -26)
    # facing East (-82 deg) down Lujiazui West Rd toward Oriental Pearl, Mingzhu Ring & Three-Piece Suite!
    write_level_dat(
        world_dir=world_dir,
        level_name="上海陆家嘴 Lujiazui",
        spawn_x=-155,
        spawn_y=-37,
        spawn_z=-26,
        spawn_angle=-82.0,
        day_time=2400,
    )

    t_exp = time.perf_counter()
    stats = g.export_anvil(os.path.join(world_dir, "region"))
    print(f"  [Export] Exported {stats['total_chunks']} chunks across 4 .mca regions in {time.perf_counter() - t_exp:.2f}s:")
    for k, v in stats.items():
        if k.endswith(".mca"):
            print(f"           - {k}: {v / (1024 * 1024):.2f} MB")
    print(f"           Total region size: {stats['total_bytes'] / (1024 * 1024):.2f} MB")

    # Phase 7: Render verification & previews (reads BACK the .mca files from disk!)
    from render_inspect import verify_and_render_world

    verify_and_render_world(world_dir, os.path.join(base_dir, "previews"))

    # Phase 8: Package world save folder into a single ready-to-import .zip file
    # (includes custom 64x64 icon.png generated by render_inspect!)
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
    print(f"  [Done] Complete pipeline finished in {time.perf_counter() - t0:.2f}s!")


if __name__ == "__main__":
    main()
