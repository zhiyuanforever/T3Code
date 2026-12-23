"""
AI-3D-Studio Blender 摄影棚与深空布光预设模板
可在任意 bpy 建模脚本中导入复用。
"""
import math
import bpy
from mathutils import Vector


def setup_space_world(scene, bg_color=(0.004, 0.008, 0.018, 1.0), strength=0.35):
    world = bpy.data.worlds.new("SpaceWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = bg_color
    bg.inputs["Strength"].default_value = strength
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return world


def _aim_light(light_obj, target=(0.0, 0.0, 0.0)):
    direction = Vector(target) - light_obj.location
    light_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_three_point_space_rig(scene, target=(0.0, 0.0, 0.0), scale=1.0):
    """三点太空硬科幻布光：太阳主光 + 地球蓝色反照率补光 + 轮廓冷光"""
    lights = []

    # 1. 太阳主方向光（暖白锐利阴影）
    sun_data = bpy.data.lights.new("KeySunLight", type="SUN")
    sun_data.energy = 5.5
    sun_data.color = (1.0, 0.95, 0.88)
    sun_data.angle = math.radians(1.2)
    sun_obj = bpy.data.objects.new("KeySunLight", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.location = Vector((16 * scale, -14 * scale, 10 * scale))
    _aim_light(sun_obj, target)
    lights.append(sun_obj)

    # 2. 地球大气蓝色反照率柔光（Area 软箱）
    earth_data = bpy.data.lights.new("EarthAlbedoBounce", type="AREA")
    earth_data.energy = 900.0 * (scale ** 2)
    earth_data.color = (0.28, 0.62, 1.0)
    earth_data.shape = "DISK"
    earth_data.size = 10.0 * scale
    earth_obj = bpy.data.objects.new("EarthAlbedoBounce", earth_data)
    scene.collection.objects.link(earth_obj)
    earth_obj.location = Vector((-10 * scale, 8 * scale, -9 * scale))
    _aim_light(earth_obj, target)
    lights.append(earth_obj)

    # 3. 顶部冷白轮廓光（凸显金属边缘和太阳能帆板倒角）
    rim_data = bpy.data.lights.new("RimAccentLight", type="AREA")
    rim_data.energy = 420.0 * (scale ** 2)
    rim_data.color = (0.72, 0.86, 1.0)
    rim_data.shape = "RECTANGLE"
    rim_data.size = 8.0 * scale
    rim_data.size_y = 3.0 * scale
    rim_obj = bpy.data.objects.new("RimAccentLight", rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = Vector((-8 * scale, 14 * scale, 9 * scale))
    _aim_light(rim_obj, target)
    lights.append(rim_obj)

    return lights


def add_product_studio_rig(scene, target=(0.0, 0.0, 0.0), scale=1.0):
    """摄影棚产品展示布光"""
    setup_space_world(scene, bg_color=(0.03, 0.035, 0.045, 1.0), strength=0.65)
    key = bpy.data.lights.new("StudioKey", type="AREA")
    key.energy = 600.0 * (scale ** 2)
    key.color = (1.0, 0.98, 0.94)
    key.size = 6.0 * scale
    key_obj = bpy.data.objects.new("StudioKey", key)
    scene.collection.objects.link(key_obj)
    key_obj.location = Vector((7 * scale, -7 * scale, 8 * scale))
    _aim_light(key_obj, target)

    fill = bpy.data.lights.new("StudioFill", type="AREA")
    fill.energy = 260.0 * (scale ** 2)
    fill.color = (0.72, 0.85, 1.0)
    fill.size = 8.0 * scale
    fill_obj = bpy.data.objects.new("StudioFill", fill)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = Vector((-8 * scale, -4 * scale, 4 * scale))
    _aim_light(fill_obj, target)

    rim = bpy.data.lights.new("StudioRim", type="AREA")
    rim.energy = 320.0 * (scale ** 2)
    rim.color = (0.92, 0.96, 1.0)
    rim.size = 5.0 * scale
    rim_obj = bpy.data.objects.new("StudioRim", rim)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = Vector((0.0, 9 * scale, 6 * scale))
    _aim_light(rim_obj, target)

    return [key_obj, fill_obj, rim_obj]
