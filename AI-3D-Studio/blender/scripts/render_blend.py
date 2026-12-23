"""
AI-3D-Studio 通用 .blend 后台渲染脚本
支持单帧、动画帧范围与断点续渲染（跳过已存在的输出帧文件）。
"""
import argparse
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bpy
import common_utils as cu


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    parser.add_argument("--engine", default="CYCLES")
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--frame-start", type=int, default=1)
    parser.add_argument("--frame-end", type=int, default=1)
    parser.add_argument("--samples", type=int, default=48)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--resume", action="store_true", default=True)
    return parser.parse_args(argv)


def main():
    args = parse_args()
    scene = bpy.context.scene
    cu.configure_render_engine(
        scene,
        engine=args.engine,
        width=args.width,
        height=args.height,
        samples=args.samples,
        seed=args.seed,
        fps=args.fps,
    )
    scene.frame_start = args.frame_start
    scene.frame_end = args.frame_end

    out_dir = os.path.dirname(os.path.abspath(args.output))
    os.makedirs(out_dir, exist_ok=True)

    if args.frame_start == args.frame_end:
        scene.frame_set(args.frame_start)
        final_path = args.output.replace("####", f"{args.frame_start:04d}")
        cu.render_still(scene, final_path)
    else:
        for f in range(args.frame_start, args.frame_end + 1):
            frame_path = (
                args.output.replace("####", f"{f:04d}")
                if "####" in args.output
                else os.path.join(out_dir, f"frame_{f:04d}.png")
            )
            if args.resume and os.path.exists(frame_path) and os.path.getsize(frame_path) > 1024:
                print(f"[render_blend] 跳过已完成帧 {f}: {frame_path}")
                continue
            scene.frame_set(f)
            cu.render_still(scene, frame_path)
            print(f"[render_blend] 进度: {f - args.frame_start + 1}/{args.frame_end - args.frame_start + 1}")


if __name__ == "__main__":
    main()
