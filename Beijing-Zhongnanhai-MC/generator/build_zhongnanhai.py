"""
Master Builder for 1:1 Scale Beijing Zhongnanhai (北京中南海 1:1 全细节复刻)
Minecraft Java World Save (Compatible with Java 26.4.1 via native Upgrade-and-Play, and 1.20.4+).

True 1:1 Metric Scale (1 block = 1 meter):
- Footprint: 896m (E-W) x 1,216m (N-S) = ~1.09 km² (56 x 76 = 4,256 chunks!)
- Complete exterior imperial architecture + FULL WALKABLE FURNISHED INTERIORS!
"""

from __future__ import annotations

import os
import shutil
import time
import zipfile

from anvil import write_level_dat
from nanhai_palaces import (
    build_fengzeyuan_and_chunouzhai,
    build_huairentang,
    build_jinggu_and_south_gardens,
    build_qinzheng_hall,
    build_xinhuamen_and_screen_wall,
    build_yingtai_island_palaces,
)
from terrain_lakes import build_terrain_lakes_and_walls, plant_imperial_garden_forests
from world_grid import WorldGrid
from zhonghai_palaces import (
    build_shuqing_and_liushuiyin,
    build_shuiyunxie_islet,
    build_supporting_courtyards_and_lakeside_pavilions,
    build_wanshan_and_qiansheng_peninsula,
    build_xihuating_compound,
    build_ziguangge_compound,
)


def main() -> None:
    t0 = time.perf_counter()
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    world_name = "北京中南海_Zhongnanhai_1比1"
    world_dir = os.path.join(base_dir, world_name)
    zip_path = os.path.join(base_dir, f"{world_name}.zip")

    print("=" * 72)
    print("  Building 1:1 Scale Beijing Zhongnanhai (北京中南海 1:1 全细节复刻)")
    print("  Footprint: 896m x 1,216m = 1.09 km² (56 x 76 = 4,256 chunks)")
    print("  Scale:     1 block = 1 meter | Full Walkable Furnished Interiors!")
    print("=" * 72)

    g = WorldGrid(min_x=-464, max_x=432, min_z=-640, max_z=576, min_y=-16, max_y=64)

    # Phase 1: Terrain, Zhonghai & Nanhai Lakes, Yingtai Island, Red Walls, Avenues, Bridges & Boats
    water_mask, yingtai_mask = build_terrain_lakes_and_walls(g)

    # Phase 2: Southern & Real-World Accurate Central-West Palaces (with full walkable furnished interiors!)
    build_xinhuamen_and_screen_wall(g)
    build_yingtai_island_palaces(g)
    build_qinzheng_hall(g)
    build_huairentang(g)
    build_fengzeyuan_and_chunouzhai(g)
    build_jinggu_and_south_gardens(g)

    # Phase 3: Northern & Zhonghai Palaces (with authentic East/West lakefront orientations!)
    build_ziguangge_compound(g)
    build_xihuating_compound(g)
    build_wanshan_and_qiansheng_peninsula(g)
    build_shuiyunxie_islet(g)
    build_shuqing_and_liushuiyin(g)
    build_supporting_courtyards_and_lakeside_pavilions(g)

    # Phase 4: Ancient Pines/Cypresses, Weeping Willows & Crabapple Blossoms
    plant_imperial_garden_forests(g, water_mask, yingtai_mask)

    # Keep spawn viewing zone (-20, 1, 514) clear WITHOUT touching the Flagpole at (-20, 505)!
    g.fill(-32, 1, 510, -8, 12, 518, "air")

    # Phase 5: Auto-connect all glass panes, fences, bars & marble balustrades
    t_conn = time.perf_counter()
    n_conn = g.auto_connect_fences_panes_walls()
    print(f"  [Post] Auto-connected {n_conn:,} balustrades / lattice panes / fences in {time.perf_counter() - t_conn:.2f}s")
    print(f"  [Stats] Unique canonical vanilla block states registered: {len(g.id_to_entry)}")
    print(f"  [Stats] Crisp Chinese text_display plaques/slogans registered: {len(g.text_displays)}")
    non_air = int((g.blocks != 0).sum())
    print(f"  [Stats] Active non-air blocks (Y=-16..+63): {non_air:,}")

    # Phase 6: Export Anvil .mca regions, entities/*.mca & level.dat
    if os.path.exists(world_dir):
        shutil.rmtree(world_dir)
    os.makedirs(world_dir, exist_ok=True)

    # Spawn slightly left of center axis (-23, 1, 514) facing NNE (-170 deg) so the central Flagpole
    # frames cleanly without blocking Xinhuamen's Golden Emblem, "新华门" plaque, or the pure-red "为人民服务" Screen Wall!
    write_level_dat(
        world_dir=world_dir,
        level_name="北京中南海 Zhongnanhai 1:1",
        spawn_x=-23,
        spawn_y=1,
        spawn_z=514,
        spawn_angle=-170.0,
        day_time=2400,
    )

    t_exp = time.perf_counter()
    stats = g.export_anvil(os.path.join(world_dir, "region"))
    ent_stats = g.export_entities(os.path.join(world_dir, "entities"))
    print(f"  [Export] Exported {stats['total_chunks']} block chunks in {time.perf_counter() - t_exp:.2f}s:")
    mca_count = sum(1 for k in stats if k.endswith(".mca"))
    print(f"           Block regions:  {mca_count} .mca files | {stats['total_bytes'] / (1024 * 1024):.2f} MB")
    print(f"           Entity regions: {ent_stats['total_entities']} text_displays across {ent_stats['entity_chunks']} chunks")

    # Phase 7: End-to-End .mca Verification & High-Res Exterior + Interior Cutaway Renders!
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
    print(f"  [Done] Complete 1:1 Zhongnanhai pipeline finished in {time.perf_counter() - t0:.2f}s!")


if __name__ == "__main__":
    main()
