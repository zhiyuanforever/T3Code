"""
AI-3D-Studio 基准作品「星球实验室」Blender 程序化轨道空间站建模与渲染脚本
功能：
1. 使用 Python bpy 程序化构建高细节硬科幻轨道空间站（核心加压舱、离心居住环与舷窗、主桁架、4组双翼硅晶太阳能帆板、对接港发光导引环、金色热控散热翼、深空抛物面通信天线、防撞航标灯）
2. 保存完整 .blend 工程文件
3. 标准化导出 .glb（同步写入项目 public/models、assets/models、exports/planet-laboratory）与 .obj
4. 使用 Cycles (OPTIX/CUDA/CPU) 自动渲染两张 1920x1080 高精度预览图（全景 + 特写）
"""
import argparse
import math
import os
import shutil
import sys
import bpy
from mathutils import Euler, Vector

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
STUDIO_ROOT = os.path.abspath(os.path.join(THIS_DIR, "..", "..", ".."))
BLENDER_ROOT = os.path.join(STUDIO_ROOT, "blender")
for sub in ("scripts", "materials", "templates"):
    p = os.path.join(BLENDER_ROOT, sub)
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
from pbr_library import make_space_materials
from studio_lighting import add_three_point_space_rig, setup_space_world


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--engine", default="CYCLES")
    parser.add_argument("--samples", type=int, default=48)
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument("--skip-render", action="store_true")
    return parser.parse_args(argv)


def assign_material(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_cylinder(name, radius, depth, location, rotation=(0, 0, 0), vertices=36, mat=None, parent=None, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    if smooth:
        set_smooth_shading(obj)
        mod = obj.modifiers.new(name="EdgeSplit", type="EDGE_SPLIT")
        mod.split_angle = math.radians(32.0)
        mod.use_edge_angle = True
    if mat:
        assign_material(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def add_box(name, size_xyz, location, rotation=(0, 0, 0), mat=None, parent=None, bevel_width=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size_xyz[0], size_xyz[1], size_xyz[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel_width > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel_width
        mod.segments = 2
    if mat:
        assign_material(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def add_torus(name, major_r, minor_r, location, rotation=(0, 0, 0), major_seg=64, minor_seg=20, mat=None, parent=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    set_smooth_shading(obj)
    if mat:
        assign_material(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def add_sphere(name, radius, location, segments=32, ring_count=16, mat=None, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments,
        ring_count=ring_count,
        radius=radius,
        location=location,
    )
    obj = bpy.context.active_object
    obj.name = name
    set_smooth_shading(obj)
    if mat:
        assign_material(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def build_orbital_station(scene):
    mats = make_space_materials()

    root = bpy.data.objects.new("OrbitalStationRoot", None)
    scene.collection.objects.link(root)

    # ==========================================================
    # 1. 中央加压核心舱段 (沿 Y 轴前后延伸)
    # ==========================================================
    # 主实验舱
    add_cylinder(
        "CoreMainModule",
        radius=0.88,
        depth=4.6,
        location=(0, 0, 0),
        rotation=(math.pi / 2, 0, 0),
        vertices=48,
        mat=mats["titanium_hull"],
        parent=root,
    )
    # 舱段装甲加强环
    for y_pos in (-2.05, -1.1, 0.0, 1.1, 2.05):
        add_torus(
            f"CoreBulkheadRing_{y_pos:.1f}",
            major_r=0.90,
            minor_r=0.075,
            location=(0, y_pos, 0),
            rotation=(math.pi / 2, 0, 0),
            major_seg=48,
            minor_seg=14,
            mat=mats["dark_armor"],
            parent=root,
        )

    # 核心舱金色热控保护罩
    add_cylinder(
        "CoreThermalShroud",
        radius=0.93,
        depth=0.95,
        location=(0, -1.55, 0),
        rotation=(math.pi / 2, 0, 0),
        vertices=36,
        mat=mats["thermal_gold"],
        parent=root,
    )

    # 前向球形对接节点舱 + 穹顶观景窗
    add_sphere("ForwardNodeHub", radius=0.95, location=(0, 2.75, 0), segments=40, ring_count=20, mat=mats["titanium_hull"], parent=root)
    add_cylinder(
        "ForwardDockingNeck",
        radius=0.52,
        depth=1.15,
        location=(0, 3.85, 0),
        rotation=(math.pi / 2, 0, 0),
        vertices=36,
        mat=mats["dark_armor"],
        parent=root,
    )
    add_torus(
        "ForwardDockingCollar",
        major_r=0.54,
        minor_r=0.06,
        location=(0, 4.42, 0),
        rotation=(math.pi / 2, 0, 0),
        mat=mats["titanium_hull"],
        parent=root,
    )
    # 发光青色对接导引环
    add_torus(
        "ForwardDockingBeaconRing",
        major_r=0.44,
        minor_r=0.032,
        location=(0, 4.46, 0),
        rotation=(math.pi / 2, 0, 0),
        mat=mats["dock_cyan"],
        parent=root,
    )

    # 顶部穹顶观景台
    add_cylinder("CupolaBase", radius=0.48, depth=0.35, location=(0, 2.75, 0.92), mat=mats["dark_armor"], parent=root)
    add_sphere("CupolaGlass", radius=0.40, location=(0, 2.75, 1.12), mat=mats["window_glow"], parent=root)

    # 后向推进服务舱与双姿态推进喷口
    add_cylinder(
        "AftServiceModule",
        radius=0.76,
        depth=1.8,
        location=(0, -3.15, 0),
        rotation=(math.pi / 2, 0, 0),
        vertices=36,
        mat=mats["dark_armor"],
        parent=root,
    )
    add_cylinder(
        "AftGoldShield",
        radius=0.80,
        depth=0.52,
        location=(0, -3.65, 0),
        rotation=(math.pi / 2, 0, 0),
        vertices=36,
        mat=mats["thermal_gold"],
        parent=root,
    )
    for idx, x_off in enumerate((-0.34, 0.34)):
        add_cylinder(
            f"AftThrusterNozzle_{idx}",
            radius=0.22,
            depth=0.55,
            location=(x_off, -4.22, 0),
            rotation=(math.pi / 2, 0, 0),
            vertices=28,
            mat=mats["truss_steel"],
            parent=root,
        )
        add_torus(
            f"AftThrusterGlow_{idx}",
            major_r=0.17,
            minor_r=0.025,
            location=(x_off, -4.48, 0),
            rotation=(math.pi / 2, 0, 0),
            mat=mats["dock_cyan"],
            parent=root,
        )

    # ==========================================================
    # 2. 离心人工重力居住环（绕 Y 轴分布于 X-Z 平面）
    # ==========================================================
    ring_radius = 2.65
    add_torus(
        "CentrifugeHabitatRing",
        major_r=ring_radius,
        minor_r=0.34,
        location=(0, 0.25, 0),
        rotation=(math.pi / 2, 0, 0),
        major_seg=72,
        minor_seg=24,
        mat=mats["titanium_hull"],
        parent=root,
    )
    # 居住环外侧装甲脊线与发光舷窗阵列
    num_segments = 16
    for i in range(num_segments):
        angle = (2.0 * math.pi * i) / num_segments
        cx = math.cos(angle) * ring_radius
        cz = math.sin(angle) * ring_radius
        # 装甲肋环
        add_torus(
            f"RingRib_{i:02d}",
            major_r=0.365,
            minor_r=0.036,
            location=(cx, 0.25, cz),
            rotation=(0, -angle, 0),
            major_seg=24,
            minor_seg=10,
            mat=mats["dark_armor"],
            parent=root,
        )
        # 发光观景舷窗（面向外侧偏前）
        win_r = ring_radius + 0.31
        wx = math.cos(angle + math.pi / num_segments) * win_r
        wz = math.sin(angle + math.pi / num_segments) * win_r
        add_box(
            f"RingWindow_{i:02d}",
            size_xyz=(0.06, 0.16, 0.34),
            location=(wx, 0.25, wz),
            rotation=(0, -(angle + math.pi / num_segments), 0),
            mat=mats["window_glow"],
            parent=root,
        )

    # 4 根径向加压电梯通道辐条（45度错开主太阳能桁架）
    for idx in range(4):
        spoke_angle = math.radians(45 + idx * 90)
        sx = math.cos(spoke_angle) * (ring_radius * 0.5)
        sz = math.sin(spoke_angle) * (ring_radius * 0.5)
        add_cylinder(
            f"CentrifugeSpoke_{idx}",
            radius=0.18,
            depth=ring_radius - 0.55,
            location=(sx, 0.25, sz),
            rotation=(0, math.pi / 2 - spoke_angle, 0),
            vertices=24,
            mat=mats["truss_steel"],
            parent=root,
        )

    # ==========================================================
    # 3. 主横向结构桁架与 4 组双翼太阳能帆板阵列 (沿 X 轴展开)
    # ==========================================================
    # 中央横向桁架主梁（避开居住环位置，位于 y = -1.65）
    truss_y = -1.65
    add_box(
        "MainTrussBeam",
        size_xyz=(13.6, 0.34, 0.34),
        location=(0, truss_y, 0),
        mat=mats["truss_steel"],
        parent=root,
        bevel_width=0.02,
    )
    # 桁架斜撑加强块
    for x_pos in (-5.6, -3.6, -1.8, 1.8, 3.6, 5.6):
        add_box(
            f"TrussJoint_{x_pos:.1f}",
            size_xyz=(0.45, 0.48, 0.48),
            location=(x_pos, truss_y, 0),
            mat=mats["dark_armor"],
            parent=root,
            bevel_width=0.03,
        )

    # 4 对大型太阳能帆板（左右各 2 组，上下对称双翼，带微倾受光角）
    wing_x_positions = (-5.6, -3.6, 3.6, 5.6)
    panel_tilt = math.radians(18.0)
    for w_idx, wx in enumerate(wing_x_positions):
        # 帆板旋转伺服轴
        add_cylinder(
            f"SolarGimbal_{w_idx}",
            radius=0.14,
            depth=7.8,
            location=(wx, truss_y, 0),
            rotation=(panel_tilt, 0, 0),
            vertices=20,
            mat=mats["titanium_hull"],
            parent=root,
        )
        for side_label, z_sign in (("Top", 1.0), ("Bot", -1.0)):
            z_center = z_sign * 2.15
            # 面板金属外框
            add_box(
                f"SolarFrame_{w_idx}_{side_label}",
                size_xyz=(1.42, 0.055, 3.55),
                location=(wx, truss_y - z_center * math.sin(panel_tilt), z_center * math.cos(panel_tilt)),
                rotation=(panel_tilt, 0, 0),
                mat=mats["dark_armor"],
                parent=root,
                bevel_width=0.01,
            )
            # 深蓝单晶硅电池板面
            add_box(
                f"SolarSilicon_{w_idx}_{side_label}",
                size_xyz=(1.30, 0.072, 3.42),
                location=(wx, truss_y - z_center * math.sin(panel_tilt), z_center * math.cos(panel_tilt)),
                rotation=(panel_tilt, 0, 0),
                mat=mats["solar_cell"],
                parent=root,
            )
            # 翼尖红色防撞航标灯
            tip_z = z_sign * 3.98
            add_sphere(
                f"WingBeacon_{w_idx}_{side_label}",
                radius=0.065,
                location=(wx, truss_y - tip_z * math.sin(panel_tilt), tip_z * math.cos(panel_tilt)),
                segments=14,
                ring_count=8,
                mat=mats["beacon_red"],
                parent=root,
            )

    # ==========================================================
    # 4. 金色热控散热翼与深空抛物面通信天线
    # ==========================================================
    for side_idx, sx in enumerate((-2.05, 2.05)):
        add_box(
            f"ThermalRadiator_{side_idx}",
            size_xyz=(0.06, 2.2, 1.35),
            location=(sx, -2.85, -0.85),
            rotation=(0, math.radians(15 * (1 if sx > 0 else -1)), 0),
            mat=mats["thermal_gold"],
            parent=root,
            bevel_width=0.01,
        )

    # 顶部高增益通信抛物面天线
    add_cylinder("AntennaMast", radius=0.08, depth=1.35, location=(0, 1.45, 1.45), mat=mats["truss_steel"], parent=root)
    bpy.ops.mesh.primitive_cone_add(
        vertices=40,
        radius1=0.72,
        radius2=0.14,
        depth=0.28,
        location=(0, 1.65, 2.18),
        rotation=(math.radians(-62), 0, 0),
    )
    dish = bpy.context.active_object
    dish.name = "HighGainDish"
    set_smooth_shading(dish)
    assign_material(dish, mats["antenna_white"])
    dish.parent = root

    add_sphere("AntennaFeedHorn", radius=0.09, location=(0, 2.02, 2.40), mat=mats["thermal_gold"], parent=root)

    # 底部科研望远镜模块
    add_cylinder("ScienceTelescope", radius=0.32, depth=1.4, location=(0, 2.75, -1.25), mat=mats["dark_armor"], parent=root)
    add_torus("TelescopeLensRing", major_r=0.28, minor_r=0.035, location=(0, 2.75, -1.94), mat=mats["dock_cyan"], parent=root)

    return root


def main():
    args = parse_args()
    scene = clear_scene()
    setup_space_world(scene, bg_color=(0.004, 0.008, 0.018, 1.0), strength=0.35)

    build_orbital_station(scene)
    add_three_point_space_rig(scene, target=(0.0, 0.0, 0.0), scale=1.2)

    # 设置英雄机位与特写机位（确保 16:9 画面完整囊括空间站翼展与特写焦点）
    cam_hero = create_camera("HeroCamera", location=(15.5, 13.8, 7.2), target=(0.0, -0.35, 0.0), lens=38.0)
    cam_closeup = create_camera("CloseupCamera", location=(6.8, 8.6, 3.6), target=(0.0, 1.0, 0.2), lens=48.0)
    scene.camera = cam_hero

    # 保存工程文件
    blend_path = os.path.join(THIS_DIR, "planet_laboratory_station.blend")
    save_blend(blend_path)

    # 导出标准 GLB（仅导出模型，不导出相机和灯光）
    project_glb = os.path.join(STUDIO_ROOT, "projects", "Planet-Laboratory", "public", "models", "orbital_station.glb")
    export_glb(project_glb)

    # 同步到中央资产库与导出目录
    assets_glb = os.path.join(STUDIO_ROOT, "assets", "models", "orbital_station.glb")
    exports_glb = os.path.join(STUDIO_ROOT, "exports", "planet-laboratory", "orbital_station.glb")
    exports_obj = os.path.join(STUDIO_ROOT, "exports", "planet-laboratory", "orbital_station.obj")
    for dst in (assets_glb, exports_glb):
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(project_glb, dst)
    export_obj(exports_obj)

    backend = "SKIPPED"
    if not args.skip_render:
        backend = configure_render_engine(
            scene,
            engine=args.engine,
            width=args.width,
            height=args.height,
            samples=args.samples,
            seed=42,
            prefer_gpu=True,
        )
        renders_dir = os.path.join(STUDIO_ROOT, "renders", "planet-laboratory")
        previews_dir = os.path.join(STUDIO_ROOT, "previews", "planet-laboratory")
        os.makedirs(renders_dir, exist_ok=True)
        os.makedirs(previews_dir, exist_ok=True)

        hero_png = os.path.join(renders_dir, "blender_station_hero.png")
        closeup_png = os.path.join(renders_dir, "blender_station_closeup.png")

        render_still(scene, hero_png, camera=cam_hero)
        render_still(scene, closeup_png, camera=cam_closeup)

        shutil.copy2(hero_png, os.path.join(previews_dir, "01_blender_station_hero.png"))
        shutil.copy2(closeup_png, os.path.join(previews_dir, "02_blender_station_closeup.png"))

    print(f"[build_station] DONE backend={backend} blend={blend_path} glb={project_glb}")


if __name__ == "__main__":
    main()
