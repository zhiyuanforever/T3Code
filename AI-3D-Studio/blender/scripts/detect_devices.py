"""
AI-3D-Studio Blender 渲染设备探测脚本
安全检测本机 Blender 实际支持的渲染后端：OPTIX / CUDA / HIP / ONEAPI / CPU
仅写入指定 JSON 文件，不修改用户偏好设置。
"""
import argparse
import json
import sys
import bpy


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, help="JSON 输出路径")
    return parser.parse_args(argv)


def detect_backends():
    backends = {}
    prefs = bpy.context.preferences.addons.get("cycles")
    if prefs is None:
        return {
            "CPU": {"available": True, "devices": ["CPU"]},
        }
    cprefs = prefs.preferences
    for backend in ["OPTIX", "CUDA", "HIP", "ONEAPI"]:
        try:
            cprefs.compute_device_type = backend
            cprefs.get_devices()
            gpu_devices = [
                d.name
                for d in cprefs.devices
                if d.type == backend
            ]
            backends[backend] = {
                "available": len(gpu_devices) > 0,
                "devices": gpu_devices,
            }
        except Exception as exc:
            backends[backend] = {
                "available": False,
                "devices": [],
                "reason": str(exc),
            }

    backends["CPU"] = {"available": True, "devices": ["CPU"]}

    recommended = "CPU"
    for candidate in ["OPTIX", "CUDA", "HIP", "ONEAPI"]:
        if backends.get(candidate, {}).get("available"):
            recommended = candidate
            break

    return {
        "blenderVersion": bpy.app.version_string,
        "pythonVersion": sys.version.split()[0],
        "recommendedBackend": recommended,
        "backends": backends,
    }


def main():
    args = parse_args()
    data = detect_backends()
    with open(args.output, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
    print(f"[detect_devices] 推荐渲染后端: {data['recommendedBackend']}")


if __name__ == "__main__":
    main()
