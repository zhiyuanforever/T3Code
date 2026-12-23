"""
AI-3D-Studio Blender 最小化设备渲染验证脚本
验证：Cycles GPU (OptiX/CUDA) 或 CPU 后台渲染、GLB 导出、.blend 保存。
"""
import argparse
import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BLENDER_ROOT = os.path.dirname(SCRIPT_DIR)
for p in (SCRIPT_DIR, os.path.join(BLENDER_ROOT, "materials")):
    if p not in sys.path:
        sys.path.insert(0, p)

import bpy
import common_utils as cu
import pbr_library as matlib


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--engine", default="CYCLES")
    parser.add_argument("--samples", type=int, default=16)
    return parser.parse_args(argv)


def main():
    args = parse_args()
    os.makedirs(args.out_dir, exist_ok=True)
    scene = cu.clear_scene()
    backend = cu.configure_render_engine(
        scene,
        engine=args.engine,
        width=640,
        height=360,
        samples=args.samples,
        seed=42,
    )

    # 世界环境（深空微弱星蓝）
    world = bpy.data.worlds.new("SmokeWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.015, 0.025, 0.05, 1.0)
        bg.inputs["Strength"].default_value = 0.6

    mats = matlib.make_space_materials()

    # 简单测试几何：金属核心 + 发光环
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1.0, location=(0, 0, 0))
    sphere = bpy.context.active_object
    sphere.name = "TestCore"
    cu.set_smooth_shading(sphere)
    sphere.data.materials.append(mats["titanium_hull"])

    bpy.ops.mesh.primitive_torus_add(
        major_radius=1.7,
        minor_radius=0.14,
        major_segments=64,
        minor_segments=24,
        location=(0, 0, 0),
    )
    torus = bpy.context.active_object
    torus.name = "TestRing"
    torus.rotation_euler = (math.radians(22), math.radians(-15), 0)
    cu.set_smooth_shading(torus)
    torus.data.materials.append(mats["thermal_gold"])

    # 主光 + 辅光
    light_data = bpy.data.lights.new("KeySun", type="SUN")
    light_data.energy = 4.0
    light_obj = bpy.data.objects.new("KeySun", light_data)
    scene.collection.objects.link(light_obj)
    light_obj.rotation_euler = (math.radians(52), math.radians(15), math.radians(-35))

    rim_data = bpy.data.lights.new("RimLight", type="AREA")
    rim_data.energy = 180.0
    rim_data.color = (0.4, 0.72, 1.0)
    rim_data.size = 3.0
    rim_obj = bpy.data.objects.new("RimLight", rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = (-3.5, 3.0, 2.0)
    cu.point_camera_at(rim_obj, (0, 0, 0))

    cam = cu.create_camera("SmokeCam", location=(4.2, -4.6, 2.2), target=(0, 0, 0), lens=42.0)
    cu.save_blend(os.path.join(args.out_dir, "smoke_test.blend"))
    cu.export_glb(os.path.join(args.out_dir, "smoke_test.glb"))
    cu.render_still(scene, os.path.join(args.out_dir, "smoke_test.png"), camera=cam)
    print(f"[smoke_render_test] OK backend={backend}")


if __name__ == "__main__":
    main()
