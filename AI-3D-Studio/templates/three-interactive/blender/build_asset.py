"""
{{DISPLAY_NAME}} - Blender 建模并自动导出至 Three.js public/models/asset.glb
"""
import os
import sys
import bpy

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
STUDIO_ROOT = os.path.abspath(os.path.join(THIS_DIR, "..", "..", ".."))
for sub in ("scripts", "materials"):
    p = os.path.join(STUDIO_ROOT, "blender", sub)
    if p not in sys.path:
        sys.path.insert(0, p)

from common_utils import clear_scene, export_glb, save_blend, set_smooth_shading
from pbr_library import make_pbr_material


def main():
    clear_scene()
    mat = make_pbr_material("StudioAlloy", base_color=(0.24, 0.66, 0.96, 1.0), metallic=0.88, roughness=0.22)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.2, location=(0, 0, 0))
    obj = bpy.context.active_object
    set_smooth_shading(obj)
    obj.data.materials.append(mat)
    save_blend(os.path.join(THIS_DIR, "asset.blend"))
    export_glb(os.path.join(THIS_DIR, "..", "public", "models", "asset.glb"))


if __name__ == "__main__":
    main()
