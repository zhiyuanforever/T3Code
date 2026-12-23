"""
AI-3D-Studio Blender 公共工具模块
提供：
- 场景清理与确定性初始化
- Cycles / EEVEE 渲染引擎与实际 GPU 后端自动配置（OPTIX -> CUDA -> HIP -> ONEAPI -> CPU）
- GLB / GLTF / OBJ / STL 标准化导出（处理 Blender Z-up 到 Three.js Y-up 坐标轴转换与单位规范）
- 相机朝向辅助与单张/序列安全渲染
"""
import math
import os
import bpy
from mathutils import Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    return scene


def configure_render_engine(
    scene,
    engine="CYCLES",
    width=1920,
    height=1080,
    samples=48,
    seed=42,
    prefer_gpu=True,
    fps=30,
):
    scene.render.resolution_x = int(width)
    scene.render.resolution_y = int(height)
    scene.render.resolution_percentage = 100
    scene.render.fps = int(fps)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    engine_upper = (engine or "CYCLES").upper()
    active_backend = "CPU"

    if engine_upper in ("EEVEE", "BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        # Blender 4.2+ uses BLENDER_EEVEE_NEXT
        try:
            scene.render.engine = "BLENDER_EEVEE_NEXT"
        except Exception:
            scene.render.engine = "BLENDER_EEVEE"
        if hasattr(scene, "eevee"):
            scene.eevee.taa_render_samples = max(16, int(samples))
        active_backend = "EEVEE_GPU"
    else:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = max(8, int(samples))
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.02
        scene.cycles.seed = int(seed)
        scene.cycles.use_denoising = True
        try:
            scene.cycles.denoiser = "OPENIMAGEDENOISE"
        except Exception:
            pass
        scene.cycles.max_bounces = 8
        scene.cycles.diffuse_bounces = 4
        scene.cycles.glossy_bounces = 4
        scene.cycles.transmission_bounces = 6
        scene.cycles.transparent_max_bounces = 8

        if prefer_gpu:
            cycles_addon = bpy.context.preferences.addons.get("cycles")
            if cycles_addon is not None:
                cprefs = cycles_addon.preferences
                for backend in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
                    try:
                        cprefs.compute_device_type = backend
                        cprefs.get_devices()
                        matched = [d for d in cprefs.devices if d.type == backend]
                        if matched:
                            for dev in cprefs.devices:
                                dev.use = dev.type == backend
                            scene.cycles.device = "GPU"
                            active_backend = backend
                            break
                    except Exception:
                        continue
            if active_backend == "CPU":
                scene.cycles.device = "CPU"
        else:
            scene.cycles.device = "CPU"

    print(f"[blender] 渲染引擎={scene.render.engine}, 后端={active_backend}, 分辨率={width}x{height}, 采样={samples}")
    return active_backend


def point_camera_at(cam_obj, target=(0.0, 0.0, 0.0)):
    direction = Vector(target) - cam_obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()


def create_camera(name, location, target=(0.0, 0.0, 0.0), lens=45.0, clip_end=1000.0):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam_data.clip_start = 0.05
    cam_data.clip_end = clip_end
    cam_obj = bpy.data.objects.new(name, cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector(location)
    point_camera_at(cam_obj, target)
    return cam_obj


def set_smooth_shading(obj):
    if obj.type != "MESH" or obj.data is None:
        return
    mesh = obj.data
    if hasattr(mesh, "polygons"):
        for poly in mesh.polygons:
            poly.use_smooth = True


def export_glb(filepath, selected_only=False):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    # glTF 导出默认自动将 Blender Z-up 转换为 Three.js Y-up (export_yup=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=selected_only,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_lights=False,
        export_cameras=False,
        export_animations=True,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[blender] 已导出 GLB: {filepath} ({size_kb:.1f} KB)")
    return filepath


def export_gltf(filepath, selected_only=False):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLTF_SEPARATE",
        use_selection=selected_only,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    print(f"[blender] 已导出 GLTF: {filepath}")
    return filepath


def export_obj(filepath):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    bpy.ops.wm.obj_export(filepath=filepath, export_triangulated_mesh=False)
    print(f"[blender] 已导出 OBJ: {filepath}")
    return filepath


def export_stl(filepath):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    bpy.ops.wm.stl_export(filepath=filepath)
    print(f"[blender] 已导出 STL: {filepath}")
    return filepath


def save_blend(filepath):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=filepath)
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[blender] 已保存工程: {filepath} ({size_kb:.1f} KB)")
    return filepath


def render_still(scene, filepath, camera=None):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    if camera is not None:
        scene.camera = camera
    scene.render.filepath = filepath
    bpy.ops.render.render(write_still=True)
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[blender] 已渲染图片: {filepath} ({size_kb:.1f} KB)")
    return filepath
