"""
{{DISPLAY_NAME}} - 全链路 Blender 建模 -> GLB 导出 -> Cycles 预览渲染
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

from common_utils import clear_scene, configure_render_engine, create_camera, export_glb, render_still, save_blend, set_smooth_shading
from pbr_library import make_pbr_material
from studio_lighting import add_three_point_space_rig, setup_space_world


def main():
    scene = clear_scene()
    setup_space_world(scene)
    add_three_point_space_rig(scene)

    alloy = make_pbr_material("HeroAlloy", base_color=(0.76, 0.80, 0.86, 1.0), metallic=0.88, roughness=0.25)
    glow = make_pbr_material("HeroGlow", base_color=(0.2, 0.85, 1.0, 1.0), metallic=0.1, roughness=0.15, emission_color=(0.2, 0.85, 1.0, 1.0), emission_strength=4.5)

    bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=0.8, depth=2.6, location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
    body = bpy.context.active_object
    set_smooth_shading(body)
    body.data.materials.append(alloy)

    bpy.ops.mesh.primitive_torus_add(major_radius=1.55, minor_radius=0.18, major_segments=64, minor_segments=18, location=(0, 0, 0), rotation=(math.pi / 2, 0, 0))
    ring = bpy.context.active_object
    set_smooth_shading(ring)
    ring.data.materials.append(glow)

    cam = create_camera("MainCam", location=(5.2, 4.4, 2.8), target=(0, 0, 0), lens=45.0)
    scene.camera = cam

    save_blend(os.path.join(THIS_DIR, "{{PROJECT_ID}}.blend"))
    export_glb(os.path.join(THIS_DIR, "..", "public", "models", "asset.glb"))
    configure_render_engine(scene, engine="CYCLES", width=1280, height=720, samples=24, seed=42)
    render_still(scene, os.path.join(STUDIO_ROOT, "renders", "{{PROJECT_ID}}", "blender_preview.png"), camera=cam)


if __name__ == "__main__":
    main()
