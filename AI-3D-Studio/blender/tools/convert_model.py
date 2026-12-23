"""
AI-3D-Studio Blender 通用模型格式转换工具
支持将 .blend / .obj / .stl / .fbx 标准化转换为 Three.js 可用的 .glb / .gltf / .obj / .stl
用法：
  blender --background --factory-startup --python blender/tools/convert_model.py -- --input in.blend --output out.glb
"""
import argparse
import os
import sys
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SCRIPTS_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "scripts"))
if SCRIPTS_ROOT not in sys.path:
    sys.path.insert(0, SCRIPTS_ROOT)

from common_utils import clear_scene, export_glb, export_gltf, export_obj, export_stl


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    return parser.parse_args(argv)


def main():
    args = parse_args()
    in_path = os.path.abspath(args.input)
    out_path = os.path.abspath(args.output)
    in_ext = os.path.splitext(in_path)[1].lower()
    out_ext = os.path.splitext(out_path)[1].lower()

    if in_ext == ".blend":
        bpy.ops.wm.open_mainfile(filepath=in_path)
    else:
        clear_scene()
        if in_ext == ".obj":
            bpy.ops.wm.obj_import(filepath=in_path)
        elif in_ext == ".stl":
            bpy.ops.wm.stl_import(filepath=in_path)
        elif in_ext in (".glb", ".gltf"):
            bpy.ops.import_scene.gltf(filepath=in_path)
        elif in_ext == ".fbx":
            bpy.ops.import_scene.fbx(filepath=in_path)
        else:
            raise ValueError(f"不支持的输入格式: {in_ext}")

    if out_ext == ".glb":
        export_glb(out_path)
    elif out_ext == ".gltf":
        export_gltf(out_path)
    elif out_ext == ".obj":
        export_obj(out_path)
    elif out_ext == ".stl":
        export_stl(out_path)
    else:
        raise ValueError(f"不支持的输出格式: {out_ext}")


if __name__ == "__main__":
    main()
