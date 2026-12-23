"""
{{DISPLAY_NAME}} - Blender 程序化建模与渲染模板
"""
import math
import os
import sys
import bpy

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
STUDIO_ROOT = os.path.abspath(os.path.join(THIS_DIR, "..", "..", ".."))
for sub in ("scripts", "materials", "templates"):
    p = os.path.join(STUDIO_ROOT, "blender", sub)
    if p not in sys.path:
        sys.path.insert(0, p)

from common_utils import (
    clear_scene,
    configure_render_engine,
    create_camera,
    export_glb,
    export_obj,
    render_still,
    save_blend,
    set_smooth_shading,
)
from pbr_library import make_pbr_material
from studio_lighting import add_product_studio_rig


def main():
    scene = clear_scene()
    add_product_studio_rig(scene, target=(0, 0, 0.8), scale=1.0)

    gold = make_pbr_material("HeroGold", base_color=(0.88, 0.68, 0.24, 1.0), metallic=0.94, roughness=0.22)
    cyan = make_pbr_material("AccentCyan", base_color=(0.12, 0.72, 0.96, 1.0), metallic=0.75, roughness=0.24)

    bpy.ops.mesh.primitive_torus_add(major_radius=1.1, minor_radius=0.28, major_segments=64, minor_segments=24, location=(0, 0, 1.1), rotation=(math.radians(55), 0, 0))
    ring = bpy.context.active_object
    set_smooth_shading(ring)
    ring.data.materials.append(gold)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.62, location=(0, 0, 1.1))
    core = bpy.context.active_object
    set_smooth_shading(core)
    core.data.materials.append(cyan)

    cam = create_camera("MainCam", location=(4.2, -4.4, 2.8), target=(0, 0, 1.0), lens=45.0)
    scene.camera = cam

    save_blend(os.path.join(THIS_DIR, "{{PROJECT_ID}}.blend"))
    export_glb(os.path.join(STUDIO_ROOT, "exports", "{{PROJECT_ID}}", "{{PROJECT_ID}}.glb"))
    export_obj(os.path.join(STUDIO_ROOT, "exports", "{{PROJECT_ID}}", "{{PROJECT_ID}}.obj"))

    configure_render_engine(scene, engine="CYCLES", width=1280, height=720, samples=32, seed=42)
    render_still(scene, os.path.join(STUDIO_ROOT, "renders", "{{PROJECT_ID}}", "preview.png"), camera=cam)


if __name__ == "__main__":
    main()
