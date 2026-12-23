# Rule 03: Blender 自动化建模与渲染管线规范

1. 始终通过 `scripts/blender-run.mjs` 或 `scripts/lib/blender.mjs` 调用 Blender，自动复用项目便携版 `tools/blender/` 或系统安装版。
2. 渲染引擎默认调用 `common_utils.configure_render_engine()`：按 `OPTIX -> CUDA -> HIP -> ONEAPI -> CPU` 顺序自动探测启用 RTX 4060 硬件加速，并开启 OpenImageDenoise 降噪与 AgX 色彩管理。
3. 面向 Three.js 的模型必须使用标准 Principled BSDF 材质（`pbr_library.py`），并通过 `export_glb()` 启用 `export_yup=True` 与 `export_apply=True` 导出。
4. 硬表面圆柱/机械结构启用平滑着色时，应附加 `EDGE_SPLIT` 或 `BEVEL` 修改器防止 90° 端面法线拉扯。
5. 每次后台执行必须检查返回码与 Python Traceback，并将完整日志留存于 `logs/render/`。
