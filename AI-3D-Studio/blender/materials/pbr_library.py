"""
AI-3D-Studio Blender 程序化 PBR 材质库
注意：所有材质同时使用 Principled BSDF 标准参数，确保导出 GLB 后在 Three.js 中完整保留色彩、金属度、粗糙度与自发光。
"""
import bpy


def _get_or_create_material(name):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (100, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, nt, bsdf


def make_pbr_material(
    name,
    base_color=(0.75, 0.78, 0.82, 1.0),
    metallic=0.85,
    roughness=0.28,
    emission_color=None,
    emission_strength=0.0,
    coat_weight=0.0,
    alpha=1.0,
):
    mat, nt, bsdf = _get_or_create_material(name)
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = float(metallic)
    bsdf.inputs["Roughness"].default_value = float(roughness)
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = float(alpha)
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = float(coat_weight)
    if emission_color is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission_color
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = float(emission_strength)
    return mat


def make_space_materials():
    """硬科幻轨道空间站专用 PBR 材质组（glTF/Three.js 100% 兼容）"""
    return {
        "titanium_hull": make_pbr_material(
            "TitaniumHull",
            base_color=(0.74, 0.77, 0.81, 1.0),
            metallic=0.82,
            roughness=0.28,
            coat_weight=0.15,
        ),
        "dark_armor": make_pbr_material(
            "DarkArmor",
            base_color=(0.16, 0.19, 0.23, 1.0),
            metallic=0.88,
            roughness=0.36,
        ),
        "truss_steel": make_pbr_material(
            "TrussSteel",
            base_color=(0.35, 0.39, 0.44, 1.0),
            metallic=0.92,
            roughness=0.32,
        ),
        "thermal_gold": make_pbr_material(
            "ThermalGoldFoil",
            base_color=(0.86, 0.64, 0.20, 1.0),
            metallic=0.96,
            roughness=0.22,
        ),
        "solar_cell": make_pbr_material(
            "SolarArraySilicon",
            base_color=(0.04, 0.10, 0.28, 1.0),
            metallic=0.65,
            roughness=0.14,
            coat_weight=0.65,
            emission_color=(0.03, 0.09, 0.24, 1.0),
            emission_strength=0.18,
        ),
        "window_glow": make_pbr_material(
            "HabitatWindowGlow",
            base_color=(0.95, 0.86, 0.68, 1.0),
            metallic=0.1,
            roughness=0.1,
            emission_color=(1.0, 0.82, 0.52, 1.0),
            emission_strength=4.8,
        ),
        "dock_cyan": make_pbr_material(
            "DockingCyanGlow",
            base_color=(0.2, 0.85, 1.0, 1.0),
            metallic=0.1,
            roughness=0.15,
            emission_color=(0.18, 0.82, 1.0, 1.0),
            emission_strength=4.2,
        ),
        "beacon_red": make_pbr_material(
            "WarningBeaconRed",
            base_color=(1.0, 0.12, 0.08, 1.0),
            metallic=0.05,
            roughness=0.15,
            emission_color=(1.0, 0.10, 0.06, 1.0),
            emission_strength=7.5,
        ),
        "antenna_white": make_pbr_material(
            "AntennaCeramicWhite",
            base_color=(0.88, 0.90, 0.92, 1.0),
            metallic=0.25,
            roughness=0.30,
        ),
    }
